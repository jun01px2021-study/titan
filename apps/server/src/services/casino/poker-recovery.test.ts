// Poker (#848) when something stops: whatever runs twice or ends between two
// steps, a hand goes on where it was and no coin is made or lost; a table that
// is closed gives every coin back once. And the fair record of a hand.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";

import {
	CasinoTableRoundModel,
	CasinoTableSeatModel,
	CasinoTableStackModel,
	DelayedJobModel,
	LedgerEntryModel,
	mongoose,
	NotificationModel,
} from "@hype/db";

import { playPokerJob } from "../../jobs/poker-play";
import { fireTogether } from "../../jobs/test-helpers";
import { returnHeldCoins } from "../coinflip/return-held-coins";
import { setFlag } from "../core/flags";
import { type ArmedFailpoint, failOnCall } from "../market/testing/failpoint";
import { clearCache } from "../stats/cache";
import { playDueRounds } from "./poker";
import { leave } from "./poker-chairs";
import { cardHash } from "./poker-fair";
import {
	allCoins,
	coinsOf,
	endTime,
	headsUp,
	later,
	ledgerOf,
	moveNow,
	OPEN,
	openRow,
	seatPlayers,
	stackOf,
	stackRow,
	TABLE,
	timeUp,
} from "./poker-test-table";
import {
	getCards,
	getOwnHands,
	getTable,
	verifyHand,
	verifyOwnHand,
} from "./poker-views";
import {
	clearCollections,
	codeOf,
	giveRole,
	makeUser,
	setupTestDb,
} from "./test-helpers";

const setPoker = (on: boolean) =>
	setFlag("poker", on, new mongoose.Types.ObjectId());

let armed: ArmedFailpoint | null = null;

setupTestDb("poker-recovery");
beforeEach(async () => {
	await clearCollections();
	await DelayedJobModel.deleteMany({});
	clearCache();
	await setPoker(true);
});
afterEach(() => {
	armed?.restore();
	armed = null;
});

describe("stopped and started again", () => {
	test("nothing goes on before its time is over", async () => {
		await seatPlayers(100, 100);
		expect((await playDueRounds(new Date())).moved).toBe(0);
		expect((await openRow()).phase).toBe("betting");
	});

	test("with every page closed, the job alone plays the hand to its end", async () => {
		const users = await seatPlayers(100, 100);
		const { number } = await openRow();
		await endTime();
		await fireTogether(playPokerJob);
		expect(await openRow()).toMatchObject({ number, phase: "playing" });
		expect(await CasinoTableSeatModel.countDocuments()).toBe(2);
		await endTime();
		await fireTogether(playPokerJob);
		expect(await Promise.all(users.map(stackOf))).toEqual([99, 101]);
		expect(await allCoins(users)).toBe(400);
	});

	test("a move and a missed turn at the same moment lose no coin", async () => {
		const [a, b] = await headsUp();
		await Promise.all([
			codeOf(moveNow(a, "call")),
			playDueRounds(later()),
			playDueRounds(later()),
		]);
		expect(await allCoins([a, b])).toBe(400);
		expect(await CasinoTableRoundModel.countDocuments(OPEN)).toBe(1);
	});

	test("stopped in the deal, nobody has cards; the next run deals", async () => {
		const users = await seatPlayers(100, 100);
		await endTime();
		// The seats are written, then the first step of the hand fails.
		armed = failOnCall(CasinoTableSeatModel, "bulkWrite");
		expect((await playDueRounds()).failed).toHaveLength(1);
		armed.restore();
		expect((await openRow()).phase).toBe("betting");
		expect(await CasinoTableSeatModel.countDocuments()).toBe(0);
		expect(await Promise.all(users.map(stackOf))).toEqual([100, 100]);
		expect((await playDueRounds()).moved).toBe(1);
		expect(await allCoins(users)).toBe(400);
	});

	test("stopped between two turns, the hand goes on where it was", async () => {
		const [a, b] = await headsUp();
		const before = await openRow();
		// The hand is written, then the coins of the raise fail.
		armed = failOnCall(CasinoTableStackModel, "bulkWrite");
		await expect(moveNow(a, "raise", 20)).rejects.toThrow("failpoint");
		armed.restore();
		expect((await openRow()).step).toBe(before.step);
		expect(await stackOf(a)).toBe(99);
		await moveNow(a, "raise", 20);
		clearCache();
		await timeUp();
		expect(await stackOf(a)).toBe(102);
		expect(await stackOf(b)).toBe(98);
	});

	test("stopped while a player leaves, they still sit there and can leave again", async () => {
		const [a, b] = await headsUp();
		// The hand is folded and won, then the entry of the payout fails.
		armed = failOnCall(LedgerEntryModel, "insertMany");
		await expect(leave(a.id, { table: TABLE })).rejects.toThrow("failpoint");
		armed.restore();
		expect((await openRow()).phase).toBe("playing");
		expect(await stackRow(a)).toMatchObject({ coins: 99, leaving: false });
		expect(await coinsOf(a)).toBe(100);
		await leave(a.id, { table: TABLE });
		expect(await coinsOf(a)).toBe(199);
		expect(await stackOf(b)).toBe(101);
	});

	test("with no job running, the next visitor's read moves a due hand on", async () => {
		await seatPlayers(100, 100);
		await endTime();
		clearCache();
		expect((await getTable(TABLE, null)).round.playing).toBe(true);
	});
});

describe("given back", () => {
	test("the weekly reset ends a hand in the middle, every coin back once", async () => {
		const [a, b] = await headsUp();
		await moveNow(a, "raise", 20);
		await Promise.all([returnHeldCoins(), returnHeldCoins()]);
		await returnHeldCoins();
		for (const user of [a, b]) {
			// biome-ignore lint/performance/noAwaitInLoops: one player after the other
			expect(await coinsOf(user)).toBe(200);
			expect(await ledgerOf(user)).toEqual([
				["casino.poker.stake", -100],
				["casino.poker.returned", 100],
			]);
		}
		expect(await codeOf(moveNow(b, "call"))).toBe("TURN_OVER");
		expect(await playDueRounds(later())).toEqual({ failed: [], moved: 0 });
		expect(
			await NotificationModel.countDocuments({ type: "poker.refunded" })
		).toBe(2);
		const { last, round } = await getTable(TABLE, a.id);
		expect(last).toBeNull();
		expect(round).toMatchObject({ button: null, endsAt: null, seats: [] });
		const own = await getOwnHands(a.id, undefined, 10);
		expect(own.items[0]?.status).toBe("refunded");
	});

	test("a player who left the hand gets what they had in the pot", async () => {
		const users = await seatPlayers(100, 100, 100);
		const [, , c] = users;
		await timeUp();
		await leave(c?.id ?? "", { table: TABLE });
		expect(await allCoins(users)).toBe(600);
		await returnHeldCoins();
		expect(await Promise.all(users.map(coinsOf))).toEqual([200, 200, 200]);
	});

	test("between two hands, and when the flag is switched off", async () => {
		const users = await seatPlayers(100, 40);
		await setPoker(false);
		await fireTogether(playPokerJob);
		expect(await Promise.all(users.map(coinsOf))).toEqual([200, 200]);
		expect(await CasinoTableStackModel.countDocuments()).toBe(0);
		expect((await openRow()).closesAt).toBeUndefined();
	});
});

describe("the trial of staff, with the flag off", () => {
	const refunds = () =>
		NotificationModel.countDocuments({ type: "poker.refunded" });

	test("a table of admins is not cleared, and its hand goes on", async () => {
		const [a, b] = await headsUp();
		await giveRole(a, "admin");
		await giveRole(b, "root");
		await setPoker(false);
		await moveNow(a, "raise", 20);
		await fireTogether(playPokerJob);
		expect((await openRow()).phase).toBe("playing");
		expect(await stackOf(a)).toBe(80);
		// The time of the other one runs out: the job folds, as always.
		await endTime();
		await fireTogether(playPokerJob);
		expect([await stackOf(a), await stackOf(b)]).toEqual([102, 98]);
		expect(await allCoins([a, b])).toBe(400);
		expect(await refunds()).toBe(0);
	});

	test("one player at the table, and everybody gets the coins back once", async () => {
		const [a, b] = await headsUp();
		await giveRole(a, "admin");
		await moveNow(a, "raise", 20);
		await setPoker(false);
		await fireTogether(playPokerJob);
		expect([await coinsOf(a), await coinsOf(b)]).toEqual([200, 200]);
		expect(await CasinoTableStackModel.countDocuments()).toBe(0);
		expect(await refunds()).toBe(2);
	});

	test("a moderator is a player here", async () => {
		const [a, b] = await headsUp();
		await giveRole(a, "admin");
		await giveRole(b, "mod");
		await setPoker(false);
		await fireTogether(playPokerJob);
		expect([await coinsOf(a), await coinsOf(b)]).toEqual([200, 200]);
	});

	test("coins a player left in the pot close the table too", async () => {
		const users = await seatPlayers(100, 100, 100);
		await timeUp();
		const [a, b, c] = users;
		if (!(a && b && c)) {
			throw new Error("Three players expected");
		}
		await giveRole(a, "admin");
		await giveRole(b, "admin");
		await leave(c.id, { table: TABLE });
		await setPoker(false);
		await fireTogether(playPokerJob);
		expect(await Promise.all(users.map(coinsOf))).toEqual([200, 200, 200]);
	});

	test("who loses the role gets the coins back on the next run", async () => {
		const [a, b] = await headsUp();
		await giveRole(a, "admin");
		await giveRole(b, "admin");
		await setPoker(false);
		await fireTogether(playPokerJob);
		expect(await CasinoTableStackModel.countDocuments()).toBe(2);
		await giveRole(b, "user");
		await fireTogether(playPokerJob);
		expect([await coinsOf(a), await coinsOf(b)]).toEqual([200, 200]);
	});

	test("the weekly reset clears a table of admins like any other", async () => {
		const [a, b] = await headsUp();
		await giveRole(a, "admin");
		await giveRole(b, "admin");
		await setPoker(false);
		await returnHeldCoins();
		expect([await coinsOf(a), await coinsOf(b)]).toEqual([200, 200]);
		expect(await CasinoTableStackModel.countDocuments()).toBe(0);
	});
});

describe("fairness", () => {
	test("the hash is known before the deal and comes out of the locks after", async () => {
		const before = await getTable(TABLE, null);
		const [a, b] = await headsUp();
		const { hash } = before.round;
		expect((await openRow()).hash).toBe(hash);
		const cards = await getCards(a.id, TABLE);
		expect(await verifyHand(hash)).toBeNull();
		expect(await verifyOwnHand(a.id, hash)).toBeNull();
		await moveNow(a, "raise", 100);
		await moveNow(b, "call");

		const proof = await verifyHand(hash);
		expect(proof).toMatchObject({ computedHash: hash, hash, matches: true });
		expect(proof?.deck).toHaveLength(52);
		expect(proof?.board).toHaveLength(5);
		expect(proof?.shown).toHaveLength(2);
		// Place 1 is dealt to first, so the button is the second hand.
		expect(proof?.shown[1]?.map(({ card }) => card)).toEqual(cards.cards);
	});

	test("a folded hand stays closed for all but its own player", async () => {
		const { hash, number } = (await getTable(TABLE, null)).round;
		const [a] = await headsUp();
		const { cards } = await getCards(a.id, TABLE);
		expect(cards).toHaveLength(2);
		await moveNow(a, "fold");

		const proof = await verifyHand(hash);
		expect(proof).toMatchObject({ board: [], matches: true, shown: [] });
		const own = await verifyOwnHand(a.id, hash);
		expect(own?.cards.map(({ card }) => card)).toEqual(cards);
		for (const card of own?.cards ?? []) {
			expect(proof?.deck[card.position - 1]).toBe(cardHash(number, card));
			expect(JSON.stringify(proof)).not.toContain(card.salt);
		}
		const stranger = await makeUser();
		expect(await verifyOwnHand(stranger.id, hash)).toBeNull();
		const stored = await CasinoTableRoundModel.findOne({ number })
			.select("+serverSeed +result")
			.lean();
		const raw = JSON.stringify([proof, own]);
		expect(raw).not.toContain(String(stored?.serverSeed));
		expect(raw).not.toContain(String(stored?.result));
	});
});
