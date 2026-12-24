// The money of blackjack (#848): a bet, a double, a split and insurance take
// their coins once, and the last step of a round pays each seat once. What
// happens when something stops halfway: blackjack-recovery.test.ts.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";

import {
	BLACKJACK_LIMITS,
	BLACKJACK_SEATS,
} from "@hype/contracts/blackjack-rules";
import {
	CasinoTableRoundModel,
	CasinoTableSeatModel,
	DelayedJobModel,
} from "@hype/db";

import { type ArmedFailpoint, failOnCall } from "../market/testing/failpoint";
import { clearCache } from "../stats/cache";
import { currentRound, makeMove, placeBet, playDueRounds } from "./blackjack";
import {
	betOn,
	coinsOf,
	dealNow,
	endTime,
	fixDeck,
	ledgerOf,
	moveNow,
	OPEN,
	openRow,
	seated,
} from "./blackjack-test-table";
import { getOwnRounds, getTable } from "./blackjack-views";
import {
	clearCollections,
	codeOf,
	makeUser,
	setupTestDb,
} from "./test-helpers";

let armed: ArmedFailpoint | null = null;

setupTestDb("blackjack");
beforeEach(async () => {
	await clearCollections();
	await DelayedJobModel.deleteMany({});
	clearCache();
});
afterEach(() => {
	armed?.restore();
	armed = null;
});

describe("betting", () => {
	test("takes the coins once, books them and starts the clock", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const number = await betOn(user, 10);
		expect(await coinsOf(user)).toBe(90);
		expect(await ledgerOf(user)).toEqual([["casino.blackjack.stake", -10]]);
		const view = await getTable("scrap", user.id);
		expect(view.round).toMatchObject({ dealer: [], number, phase: "betting" });
		expect(view.round.endsAt).not.toBeNull();
		expect(view.mine).toBe(0);
		expect(view.round.seats[0]?.coins).toBe(10);
		expect(view.tables[0]).toEqual({ players: 1, table: "scrap" });
	});

	test("a second bet joins the first one and leaves the clock alone", async () => {
		const user = await makeUser({ luckycoins: 100 });
		await betOn(user, 10);
		const first = await openRow();
		await betOn(user, 5);
		const round = await openRow();
		expect(round.closesAt).toEqual(first.closesAt);
		expect(round.seatCount).toBe(1);
		expect(round.coins).toBe(15);
		expect(await CasinoTableSeatModel.countDocuments()).toBe(1);
	});

	test("players who sit down at the same moment get seats of their own", async () => {
		const users = await Promise.all(
			[1, 2, 3].map(() => makeUser({ luckycoins: 100 }))
		);
		await currentRound("scrap");
		await Promise.all(users.map((user) => betOn(user, 10)));
		const seats = await CasinoTableSeatModel.find().lean();
		expect(seats.map(({ position }) => position).sort()).toEqual([0, 1, 2]);
		expect((await openRow()).coins).toBe(30);
	});

	test("the limits hold over the whole bet; nothing is taken past them", async () => {
		const { max } = BLACKJACK_LIMITS.scrap;
		const user = await makeUser({ luckycoins: 1000 });
		expect(await codeOf(betOn(user, max + 1))).toBe("BET_LIMIT");
		expect(await codeOf(betOn(user, max))).toBe("OK");
		expect(await codeOf(betOn(user, 1))).toBe("BET_LIMIT");
		const { number } = await currentRound("reclaimed");
		const small = { coins: 1, round: number, table: "reclaimed" as const };
		expect(await codeOf(placeBet(user.id, small))).toBe("BET_LIMIT");
		expect(await coinsOf(user)).toBe(1000 - max);
	});

	test("a short balance changes nothing", async () => {
		const user = await makeUser({ luckycoins: 5 });
		expect(await codeOf(betOn(user, 6))).toBe("INSUFFICIENT");
		expect(await coinsOf(user)).toBe(5);
		expect(await ledgerOf(user)).toEqual([]);
		expect((await openRow()).closesAt).toBeUndefined();
	});

	test("a round that is over, or is not the one shown, takes no bet", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const number = await betOn(user, 10);
		const bet = (round: number) =>
			codeOf(placeBet(user.id, { coins: 10, round, table: "scrap" }));
		expect(await bet(number + 1)).toBe("CLOSED");
		await endTime();
		expect(await bet(number)).toBe("CLOSED");
		expect(await coinsOf(user)).toBe(90);
	});

	test("a full table takes nobody new", async () => {
		const user = await makeUser({ luckycoins: 100 });
		await currentRound("scrap");
		await CasinoTableRoundModel.updateOne(OPEN, {
			$set: { seatCount: BLACKJACK_SEATS },
		});
		expect(await codeOf(betOn(user, 10))).toBe("TABLE_FULL");
		expect(await coinsOf(user)).toBe(100);
	});

	test("stopped halfway, a bet leaves no trace and can be made again", async () => {
		const user = await makeUser({ luckycoins: 100 });
		await currentRound("scrap");
		armed = failOnCall(CasinoTableSeatModel, "updateOne");
		await expect(betOn(user, 10)).rejects.toThrow("failpoint");
		armed.restore();
		expect(await coinsOf(user)).toBe(100);
		expect(await ledgerOf(user)).toEqual([]);
		await betOn(user, 10);
		expect(await coinsOf(user)).toBe(90);
	});
});

describe("a round", () => {
	test("pays each seat once and opens the next one", async () => {
		const winner = await makeUser({ luckycoins: 100 });
		const loser = await makeUser({ luckycoins: 100 });
		const number = await betOn(winner, 10);
		await betOn(loser, 20);
		await fixDeck({ dealer: "Ts 8c", seats: ["Th 9h", "Td 7d"] });
		await dealNow();
		await moveNow(winner, "stand");
		expect(await coinsOf(winner)).toBe(90);
		await moveNow(loser, "stand");
		expect(await coinsOf(winner)).toBe(110);
		expect(await coinsOf(loser)).toBe(80);
		expect(await ledgerOf(winner)).toEqual([
			["casino.blackjack.stake", -10],
			["casino.blackjack.won", 20],
		]);
		expect(await ledgerOf(loser)).toEqual([["casino.blackjack.stake", -20]]);
		const view = await getTable("scrap", loser.id);
		expect(view.round.number).toBeGreaterThan(number);
		expect(view.round.endsAt).toBeNull();
		expect(view.last).toMatchObject({ dealer: ["Ts", "8c"], number });
		expect(view.mine).toBeNull();
		expect(view.mineLast).toBe(1);
		const own = await getOwnRounds(winner.id, undefined, 10);
		expect(own.items[0]).toMatchObject({
			coins: 10,
			dealer: ["Ts", "8c"],
			payout: 20,
			status: "settled",
		});
		expect(own.items[0]?.hands[0]?.result).toBe("win");
	});

	test("a blackjack pays 3 to 2, rounded down to whole coins", async () => {
		const { user } = await seated(5, { dealer: "9s 7c", seats: ["Ah Kh"] });
		expect(await coinsOf(user)).toBe(100 - 5 + 5 + 7);
	});

	test("the dealer's blackjack takes the bet and pays insurance", async () => {
		const { user } = await seated(10, { dealer: "As Kc", seats: ["Th 9h"] });
		const asked = await getTable("scrap", user.id);
		expect(asked.round.phase).toBe("insurance");
		expect(asked.round.dealer).toEqual(["As"]);
		await moveNow(user, "insurance");
		expect(await coinsOf(user)).toBe(100);
		expect(await ledgerOf(user)).toEqual([
			["casino.blackjack.stake", -10],
			["casino.blackjack.stake", -5],
			["casino.blackjack.won", 15],
		]);
	});

	test("without an answer nobody pays for insurance", async () => {
		const { user } = await seated(10, { dealer: "As 9c", seats: ["Th 9h"] });
		await endTime();
		await playDueRounds();
		expect(await coinsOf(user)).toBe(90);
		await moveNow(user, "stand");
		// 19 against 20.
		expect(await coinsOf(user)).toBe(90);
	});

	test("split and double each take their coins, and each hand is paid", async () => {
		const { user } = await seated(10, {
			dealer: "Ts 8c",
			draws: "3d Kd Td",
			seats: ["8h 8d"],
		});
		await moveNow(user, "split");
		expect(await coinsOf(user)).toBe(80);
		await moveNow(user, "double");
		expect(await coinsOf(user)).toBe(70);
		await moveNow(user, "stand");
		// 21 with 20 coins on it wins, 18 against 18 is a push.
		expect(await coinsOf(user)).toBe(120);
		expect((await ledgerOf(user)).at(-1)).toEqual(["casino.blackjack.won", 50]);
		expect((await openRow()).coins).toBe(0);
	});

	test("a double without the coins for it changes nothing", async () => {
		const user = await makeUser({ luckycoins: 15 });
		await betOn(user, 10);
		await fixDeck({ dealer: "Ts 7c", draws: "9d", seats: ["6h 5h"] });
		await dealNow();
		expect(await codeOf(moveNow(user, "double"))).toBe("INSUFFICIENT");
		expect(await coinsOf(user)).toBe(5);
		expect((await openRow()).step).toBe(1);
		expect(await codeOf(moveNow(user, "stand"))).toBe("OK");
	});
});

describe("one turn", () => {
	test("two requests for the same turn: one counts, one is refused", async () => {
		const { number, user } = await seated(10, {
			dealer: "Ts 7c",
			draws: "2d 3d",
			seats: ["5h 4h"],
		});
		const { step } = await openRow();
		const hit = () =>
			codeOf(
				makeMove(user.id, { move: "hit", round: number, step, table: "scrap" })
			);
		expect((await Promise.all([hit(), hit()])).sort()).toEqual([
			"OK",
			"TURN_OVER",
		]);
		const seat = await CasinoTableSeatModel.findOne({ number }).lean();
		expect(seat?.hands?.[0]?.cards).toEqual(["5h", "4h", "2d"]);
	});

	test("two doubles at once take the coins once", async () => {
		const { number, user } = await seated(10, {
			dealer: "Ts 7c",
			draws: "9d",
			seats: ["6h 5h"],
		});
		const { step } = await openRow();
		const double = () =>
			codeOf(
				makeMove(user.id, {
					move: "double",
					round: number,
					step,
					table: "scrap",
				})
			);
		expect((await Promise.all([double(), double()])).sort()).toEqual([
			"OK",
			"TURN_OVER",
		]);
		expect(await coinsOf(user)).toBe(100 - 20 + 40);
	});

	test("nobody plays for somebody else, or out of turn", async () => {
		const first = await makeUser({ luckycoins: 100 });
		const second = await makeUser({ luckycoins: 100 });
		const stranger = await makeUser({ luckycoins: 100 });
		await betOn(first, 10);
		await betOn(second, 10);
		await fixDeck({ dealer: "Ts 7c", seats: ["6h 5h", "Th 9h"] });
		await dealNow();
		expect(await codeOf(moveNow(second, "stand"))).toBe("TURN_OVER");
		expect(await codeOf(moveNow(stranger, "stand"))).toBe("TURN_OVER");
		expect(await codeOf(moveNow(first, "split"))).toBe("MOVE_NOT_ALLOWED");
		expect(await codeOf(moveNow(first, "stand"))).toBe("OK");
		expect(await codeOf(moveNow(second, "stand"))).toBe("OK");
	});

	test("a missed turn stands, and the next player gets the turn", async () => {
		const away = await makeUser({ luckycoins: 100 });
		const next = await makeUser({ luckycoins: 100 });
		await betOn(away, 10);
		await betOn(next, 10);
		await fixDeck({ dealer: "Ts 7c", seats: ["Th 9h", "Td 8d"] });
		await dealNow();
		await endTime();
		expect(await codeOf(moveNow(away, "hit"))).toBe("TURN_OVER");
		await playDueRounds();
		const view = await getTable("scrap", next.id);
		expect(view.round.turn).toEqual({ hand: 0, position: 1 });
		await moveNow(next, "stand");
		expect(await coinsOf(away)).toBe(110);
		expect(await coinsOf(next)).toBe(110);
	});
});
