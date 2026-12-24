// The money of crash (#155): a bet takes the coins once, a cash-out pays once
// and only before the crash, by the server's clock, and the end pays every
// automatic cash-out once.
import { beforeEach, describe, expect, test } from "bun:test";

import {
	CRASH_BETTING_MS,
	CRASH_MAX_PLAYERS,
	CRASH_TOP,
	crashMultiplierAt,
	crashPayout,
	crashPoint,
	crashTimeOf,
} from "@hype/contracts/crash-rules";
import {
	CasinoTableRoundModel,
	CasinoTableSeatModel,
	DelayedJobModel,
} from "@hype/db";
import { roll } from "@hype/db/lib/fair";

import { clearCache } from "../stats/cache";
import {
	CRASH_GRACE_MS,
	ensureOpenRound,
	placeBet,
	settleDueRounds,
} from "./crash";
import {
	betOn,
	cashOutAt,
	coinsOf,
	flownFor,
	inFlight,
	later,
	ledgerOf,
	OPEN,
	roundThatCrashesAt,
	takeoffTime,
} from "./crash-test-table";
import { getHistory, getOwnRounds, getTable, verifyRound } from "./crash-views";
import {
	clearCollections,
	codeOf,
	makeUser,
	setupTestDb,
} from "./test-helpers";

setupTestDb("crash");
beforeEach(async () => {
	await clearCollections();
	await DelayedJobModel.deleteMany({});
});

describe("betting", () => {
	test("takes the coins once, books them and starts the clock", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const number = await roundThatCrashesAt(231);
		const before = Date.now();
		await betOn(user, 10, 200);
		expect(await coinsOf(user)).toBe(90);
		expect(await ledgerOf(user)).toEqual([["casino.crash.stake", -10]]);
		const round = await ensureOpenRound("scrap");
		const startsAt = await takeoffTime();
		expect(startsAt).toBeGreaterThanOrEqual(before + CRASH_BETTING_MS);
		expect(round.closesAt?.getTime()).toBe(
			startsAt + crashTimeOf(231) + CRASH_GRACE_MS
		);
		const view = await getTable("scrap", user.id);
		expect(view.round.number).toBe(number);
		expect(view.round.coins).toBe(10);
		expect(view.round.startsAt).toBe(new Date(startsAt).toISOString());
		expect(view.mine?.auto).toBe(200);
		expect(view.mine?.cashout).toBeNull();
		expect(view.mine?.crash).toBeNull();
		expect(view.tables[0]).toEqual({ players: 1, table: "scrap" });
	});

	test("one bet for a player in a round, also when two come in at once", async () => {
		const user = await makeUser({ luckycoins: 100 });
		await ensureOpenRound("scrap");
		const codes = await Promise.all([
			codeOf(betOn(user, 10)),
			codeOf(betOn(user, 20)),
		]);
		expect(codes.sort()).toEqual(["ALREADY_IN", "OK"]);
		const round = await ensureOpenRound("scrap");
		expect(round.seatCount).toBe(1);
		expect(await coinsOf(user)).toBe(100 - round.coins);
		expect(await ledgerOf(user)).toHaveLength(1);
	});

	test("a second player leaves the clock alone", async () => {
		await betOn(await makeUser({ luckycoins: 100 }), 10);
		const first = await ensureOpenRound("scrap");
		await betOn(await makeUser({ luckycoins: 100 }), 5);
		const second = await ensureOpenRound("scrap");
		expect(second.startsAt).toEqual(first.startsAt);
		expect(second.closesAt).toEqual(first.closesAt);
		expect(second.coins).toBe(15);
	});

	test("a wrong amount, a short balance and a full round take nothing", async () => {
		const user = await makeUser({ luckycoins: 60 });
		expect(await codeOf(betOn(user, 51))).toBe("BET_LIMIT");
		const { number } = await ensureOpenRound("reclaimed");
		const big = { auto: null, coins: 100, round: number };
		expect(
			await codeOf(placeBet(user.id, { ...big, table: "reclaimed" }))
		).toBe("INSUFFICIENT");
		await ensureOpenRound("scrap");
		await CasinoTableRoundModel.updateOne(OPEN, {
			$set: { seatCount: CRASH_MAX_PLAYERS },
		});
		expect(await codeOf(betOn(user, 10))).toBe("TABLE_FULL");
		expect(await coinsOf(user)).toBe(60);
		expect(await ledgerOf(user)).toEqual([]);
	});

	test("a round that took off, or is not the one shown, takes no bet", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const late = await makeUser({ luckycoins: 100 });
		const number = await betOn(user, 10);
		const bet = { auto: null, coins: 10, table: "scrap" as const };
		expect(await codeOf(placeBet(late.id, { ...bet, round: number + 1 }))).toBe(
			"CLOSED"
		);
		await flownFor(100, CRASH_TOP);
		expect(await codeOf(placeBet(late.id, { ...bet, round: number }))).toBe(
			"CLOSED"
		);
		expect(await coinsOf(late)).toBe(100);
	});
});

describe("cashing out", () => {
	test("pays the multiplier of the server's clock and leaves the round open", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const number = await roundThatCrashesAt(500);
		await betOn(user, 10);
		await cashOutAt(user, number, await inFlight(crashTimeOf(231)));
		expect(await coinsOf(user)).toBe(113);
		expect(await ledgerOf(user)).toEqual([
			["casino.crash.stake", -10],
			["casino.crash.won", 23],
		]);
		const view = await getTable("scrap", user.id);
		expect(view.round.number).toBe(number);
		expect(view.mine?.cashout).toBe(231);
		expect(view.mine?.payout).toBe(23);
		expect(view.round.players[0]?.cashout).toBe(231);

		await settleDueRounds(later());
		expect(await coinsOf(user)).toBe(113);
		clearCache();
		const after = await getTable("scrap", user.id);
		expect(after.mineLast?.crash).toBe(500);
		expect(after.mineLast?.payout).toBe(23);
		expect((await getHistory("scrap", undefined, 5)).items[0]?.payout).toBe(23);
	});

	test("two requests at the same moment pay once", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const number = await roundThatCrashesAt(500);
		await betOn(user, 10);
		const at = await inFlight(crashTimeOf(200));
		const codes = await Promise.all(
			[1, 2, 3].map(() => codeOf(cashOutAt(user, number, at)))
		);
		expect(codes).toEqual(["OK", "OK", "OK"]);
		expect(await coinsOf(user)).toBe(110);
		expect(await ledgerOf(user)).toHaveLength(2);
	});

	test("a later request does not change the multiplier", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const number = await roundThatCrashesAt(500);
		await betOn(user, 10);
		await cashOutAt(user, number, await inFlight(crashTimeOf(200)));
		await cashOutAt(user, number, await inFlight(crashTimeOf(400)));
		expect(await coinsOf(user)).toBe(110);
		const seat = await CasinoTableSeatModel.findOne().lean();
		expect(seat?.cashout).toBe(200);
	});

	test("at the crash instant it is too late, a millisecond before it is not", async () => {
		const slow = await makeUser({ luckycoins: 100 });
		const quick = await makeUser({ luckycoins: 100 });
		const number = await roundThatCrashesAt(231);
		await betOn(slow, 10);
		await betOn(quick, 10);
		const crash = crashTimeOf(231);
		expect(await codeOf(cashOutAt(slow, number, await inFlight(crash)))).toBe(
			"CRASHED"
		);
		expect(
			await codeOf(cashOutAt(slow, number, await inFlight(crash + 1)))
		).toBe("CRASHED");
		await cashOutAt(quick, number, await inFlight(crash - 1));
		const paid = crashPayout(10, crashMultiplierAt(crash - 1));
		expect(crashMultiplierAt(crash - 1)).toBe(230);
		expect(await coinsOf(quick)).toBe(90 + paid);
		expect(await coinsOf(slow)).toBe(90);
		await settleDueRounds(later());
		expect(await coinsOf(quick)).toBe(90 + paid);
		expect(await coinsOf(slow)).toBe(90);
	});

	test("a round that crashes at 1.00x cannot be cashed out", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const number = await roundThatCrashesAt(100);
		await betOn(user, 10);
		expect(await codeOf(cashOutAt(user, number, await inFlight(0)))).toBe(
			"CRASHED"
		);
		expect(await coinsOf(user)).toBe(90);
	});

	test("the last cash-out and the end of the round at once pay once or not at all", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const number = await roundThatCrashesAt(231);
		await betOn(user, 10);
		const at = await inFlight(crashTimeOf(231) - 1);
		const [code] = await Promise.all([
			codeOf(cashOutAt(user, number, at)),
			settleDueRounds(later()),
			settleDueRounds(later()),
		]);
		const won = code === "OK";
		expect(["CRASHED", "OK"]).toContain(code);
		expect(await coinsOf(user)).toBe(won ? 113 : 90);
		const seat = await CasinoTableSeatModel.findOne().lean();
		expect(seat?.status).toBe("settled");
		expect(seat?.payout).toBe(won ? 23 : 0);
		const round = await CasinoTableRoundModel.findOne({ number }).lean();
		expect(round?.payout).toBe(won ? 23 : 0);
	});

	test("before the takeoff, without a bet or after the round it is refused", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const other = await makeUser({ luckycoins: 100 });
		const number = await roundThatCrashesAt(231);
		await betOn(user, 10);
		expect(await codeOf(cashOutAt(user, number, new Date()))).toBe(
			"NOT_STARTED"
		);
		const at = await inFlight(1000);
		expect(await codeOf(cashOutAt(other, number, at))).toBe("NO_BET");
		expect(await codeOf(cashOutAt(user, number + 1, at))).toBe("NO_BET");
		await settleDueRounds(later());
		expect(await codeOf(cashOutAt(user, number, at))).toBe("CRASHED");
		expect(await coinsOf(user)).toBe(90);
		expect(await coinsOf(other)).toBe(100);
	});
});

describe("the automatic cash-out", () => {
	test("wins up to the crash point itself, and is paid at the end", async () => {
		const low = await makeUser({ luckycoins: 100 });
		const exact = await makeUser({ luckycoins: 100 });
		const high = await makeUser({ luckycoins: 100 });
		await roundThatCrashesAt(231);
		await betOn(low, 10, 150);
		await betOn(exact, 10, 231);
		await betOn(high, 10, 232);
		expect(await settleDueRounds(later())).toEqual({ failed: [], settled: 1 });
		expect(await coinsOf(low)).toBe(105);
		expect(await coinsOf(exact)).toBe(113);
		expect(await coinsOf(high)).toBe(90);
		const own = await getOwnRounds(high.id, undefined, 10);
		expect(own.items[0]?.crash).toBe(231);
		expect(own.items[0]?.cashout).toBeNull();
	});

	test("caps a cash-out by hand that comes in after it", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const number = await roundThatCrashesAt(500);
		await betOn(user, 10, 200);
		await cashOutAt(user, number, await inFlight(crashTimeOf(300)));
		expect(await coinsOf(user)).toBe(110);
	});

	test("a cash-out by hand after the crash does not hide that it was passed", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const number = await roundThatCrashesAt(500);
		await betOn(user, 10, 200);
		const at = await inFlight(crashTimeOf(500));
		expect(await codeOf(cashOutAt(user, number, at))).toBe("OK");
		expect(await coinsOf(user)).toBe(90);
		await settleDueRounds(later());
		expect(await coinsOf(user)).toBe(110);
	});

	test("shows as soon as the round passes it", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const other = await makeUser({ luckycoins: 100 });
		await betOn(user, 10, 150);
		await betOn(other, 10, 9000);
		await flownFor(crashTimeOf(200), CRASH_TOP);
		clearCache();
		const view = await getTable("scrap", user.id);
		expect(view.mine?.cashout).toBe(150);
		expect(view.mine?.payout).toBe(15);
		expect(view.mine?.crash).toBeNull();
		expect((await getTable("scrap", other.id)).mine?.cashout).toBeNull();
	});
});

test("a round that gets to 100.00x pays everybody still in it", async () => {
	const user = await makeUser({ luckycoins: 100 });
	await roundThatCrashesAt(CRASH_TOP);
	await betOn(user, 1);
	await settleDueRounds(later());
	expect(await coinsOf(user)).toBe(199);
	const seat = await CasinoTableSeatModel.findOne().lean();
	expect(seat?.cashout).toBe(CRASH_TOP);
});

describe("fairness", () => {
	test("the crash point and the hash come out of the seeds", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const { round } = await getTable("scrap", null);
		expect(round.startsAt).toBeNull();
		await betOn(user, 10);
		expect(await verifyRound(round.hash)).toBeNull();
		await settleDueRounds(later());
		const proof = await verifyRound(round.hash);
		expect(proof?.matches).toBe(true);
		expect(proof?.computedHash).toBe(round.hash);
		expect(proof?.crash).toBe(
			crashPoint(
				roll(String(proof?.serverSeed), round.publicSeed, round.number)
			)
		);
		clearCache();
		const after = await getTable("scrap", null);
		expect(after.last[0]).toEqual({
			crash: Number(proof?.crash),
			number: round.number,
		});
	});

	test("a crash point that is not the one of the seeds is found out", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const { round } = await getTable("scrap", null);
		const real = await CasinoTableRoundModel.findOne(OPEN)
			.select("+result")
			.lean();
		await roundThatCrashesAt(Number(real?.result) === 231 ? 232 : 231);
		await betOn(user, 10);
		await settleDueRounds(later());
		expect((await verifyRound(round.hash))?.matches).toBe(false);
	});
});
