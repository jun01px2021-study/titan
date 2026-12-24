// Blackjack (#848) when something stops: whatever runs twice or ends between
// two turns, a round goes on where it was and pays each seat once, and a round
// that does not end gives every coin back. And the fair record of a round.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";

import {
	CasinoTableRoundModel,
	CasinoTableSeatModel,
	DelayedJobModel,
	LedgerEntryModel,
	NotificationModel,
} from "@hype/db";

import { playBlackjackJob } from "../../jobs/blackjack-play";
import { fireTogether } from "../../jobs/test-helpers";
import { returnHeldCoins } from "../coinflip/return-held-coins";
import { type ArmedFailpoint, failOnCall } from "../market/testing/failpoint";
import { clearCache } from "../stats/cache";
import { playDueRounds } from "./blackjack";
import {
	betOn,
	coinsOf,
	dealNow,
	endTime,
	fixDeck,
	later,
	ledgerOf,
	moveNow,
	OPEN,
	openRow,
	seated,
} from "./blackjack-test-table";
import { getOwnRounds, getTable, verifyRound } from "./blackjack-views";
import {
	clearCollections,
	codeOf,
	makeUser,
	setupTestDb,
} from "./test-helpers";

let armed: ArmedFailpoint | null = null;

setupTestDb("blackjack-recovery");
beforeEach(async () => {
	await clearCollections();
	await DelayedJobModel.deleteMany({});
	clearCache();
});
afterEach(() => {
	armed?.restore();
	armed = null;
});

describe("stopped and started again", () => {
	test("nothing goes on before its time is over", async () => {
		await betOn(await makeUser({ luckycoins: 100 }), 10);
		expect((await playDueRounds(new Date())).moved).toBe(0);
		expect((await openRow()).phase).toBe("betting");
	});

	test("with every page closed, the job alone plays the round to its end", async () => {
		const user = await makeUser({ luckycoins: 100 });
		await betOn(user, 10);
		await fixDeck({ dealer: "Ts 7c", seats: ["Th 9h"] });
		await endTime();
		await fireTogether(playBlackjackJob);
		expect((await openRow()).phase).toBe("playing");
		await endTime();
		await fireTogether(playBlackjackJob);
		expect(await coinsOf(user)).toBe(110);
		expect((await ledgerOf(user)).length).toBe(2);
	});

	test("a move and a missed turn at the same moment make one step", async () => {
		const { user } = await seated(10, { dealer: "Ts 7c", seats: ["Th 9h"] });
		await Promise.all([
			codeOf(moveNow(user, "stand")),
			playDueRounds(later()),
			playDueRounds(later()),
		]);
		expect(await coinsOf(user)).toBe(110);
		expect(await CasinoTableRoundModel.countDocuments(OPEN)).toBe(1);
	});

	test("stopped between two turns, the round goes on where it was", async () => {
		const a = await makeUser({ luckycoins: 100 });
		const b = await makeUser({ luckycoins: 100 });
		await betOn(a, 10);
		await betOn(b, 20);
		await fixDeck({ dealer: "Ts 7c", draws: "9d", seats: ["6h 5h", "Th 9h"] });
		await dealNow();
		// The coins of the double are taken, then the step fails.
		armed = failOnCall(CasinoTableSeatModel, "bulkWrite");
		await expect(moveNow(a, "double")).rejects.toThrow("failpoint");
		armed.restore();
		expect(await coinsOf(a)).toBe(90);
		const seat = await CasinoTableSeatModel.findOne({
			userId: a.userId,
		}).lean();
		expect(seat?.hands?.[0]?.cards).toEqual(["6h", "5h"]);

		await moveNow(a, "double");
		clearCache();
		await endTime();
		await playDueRounds();
		expect(await coinsOf(a)).toBe(120);
		expect(await coinsOf(b)).toBe(120);
	});

	test("stopped in the middle of paying, nobody is paid; the next run pays all once", async () => {
		const a = await makeUser({ luckycoins: 100 });
		const b = await makeUser({ luckycoins: 100 });
		await betOn(a, 10);
		await betOn(b, 20);
		await fixDeck({ dealer: "Ts 7c", seats: ["Th 9h", "Td 8d"] });
		await dealNow();
		await moveNow(a, "stand");
		// The first winner is paid, the entry of the second one fails.
		armed = failOnCall(LedgerEntryModel, "insertMany", 2);
		expect((await playDueRounds(later())).failed).toHaveLength(1);
		armed.restore();
		expect(await coinsOf(a)).toBe(90);
		expect(await coinsOf(b)).toBe(80);

		expect((await playDueRounds(later())).moved).toBe(1);
		expect((await playDueRounds(later())).moved).toBe(0);
		expect(await coinsOf(a)).toBe(110);
		expect(await coinsOf(b)).toBe(120);
	});

	test("with no job running, the next visitor's read moves a due round on", async () => {
		const user = await makeUser({ luckycoins: 100 });
		await betOn(user, 10);
		await fixDeck({ dealer: "Ts 7c", seats: ["Th 9h"] });
		await endTime();
		clearCache();
		expect((await getTable("scrap", null)).round.phase).toBe("playing");
	});
});

describe("given back", () => {
	test("the weekly reset ends a round in the middle of a turn, every coin back once", async () => {
		const { user } = await seated(10, {
			dealer: "Ts 7c",
			draws: "2d 3d",
			seats: ["8h 8d"],
		});
		await moveNow(user, "split");
		expect(await coinsOf(user)).toBe(80);
		await Promise.all([returnHeldCoins(), returnHeldCoins()]);
		await returnHeldCoins();
		expect(await coinsOf(user)).toBe(100);
		expect((await ledgerOf(user)).at(-1)).toEqual([
			"casino.blackjack.returned",
			20,
		]);
		expect(await codeOf(moveNow(user, "stand"))).toBe("TURN_OVER");
		expect((await playDueRounds(later())).moved).toBe(0);
		expect(await coinsOf(user)).toBe(100);
		expect(
			await NotificationModel.countDocuments({ recipientId: user.userId })
		).toBe(1);
		const own = await getOwnRounds(user.id, undefined, 10);
		expect(own.items[0]?.status).toBe("refunded");
		expect(own.items[0]?.dealer).toEqual([]);
	});
});

describe("fairness", () => {
	test("the hash is known before the bets and comes out of the seeds after", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const { round } = await getTable("scrap", null);
		await betOn(user, 10);
		expect(await verifyRound(round.hash)).toBeNull();
		// The deal, no insurance, a missed turn: at most three steps.
		for (const minutes of [1, 2, 3]) {
			// biome-ignore lint/performance/noAwaitInLoops: one step after the other
			await playDueRounds(new Date(Date.now() + minutes * 60_000));
		}
		const proof = await verifyRound(round.hash);
		expect(proof?.matches).toBe(true);
		expect(proof?.computedHash).toBe(round.hash);
		expect(proof?.deck).toHaveLength(6 * 52 * 2);
		const first = proof?.hands[0]?.[0]?.[0];
		expect(first && proof?.deck.startsWith(first)).toBe(true);
	});
});
