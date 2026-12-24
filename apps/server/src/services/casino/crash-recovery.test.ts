// Crash (#155) when something stops: whatever runs twice or ends in the middle,
// a round pays each seat once, a restart takes no coins from a player who could
// not cash out, and the weekly reset gives open bets back.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";

import { crashTimeOf } from "@hype/contracts/crash-rules";
import {
	CasinoTableRoundModel,
	CasinoTableSeatModel,
	DelayedJobModel,
	LedgerEntryModel,
	NotificationModel,
} from "@hype/db";

import { endCrashJob } from "../../jobs/crash-end";
import { fireTogether } from "../../jobs/test-helpers";
import { returnHeldCoins } from "../coinflip/return-held-coins";
import { type ArmedFailpoint, failOnCall } from "../market/testing/failpoint";
import { clearCache } from "../stats/cache";
import { settleDueRounds } from "./crash";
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
	UP_LONG,
} from "./crash-test-table";
import { getOwnRounds, getTable } from "./crash-views";
import {
	clearCollections,
	codeOf,
	makeUser,
	setupTestDb,
} from "./test-helpers";

let armed: ArmedFailpoint | null = null;

setupTestDb("crash-recovery");
beforeEach(async () => {
	await clearCollections();
	await DelayedJobModel.deleteMany({});
});
afterEach(() => {
	armed?.restore();
	armed = null;
});

describe("stopped and started again", () => {
	test("nothing ends before its time", async () => {
		await betOn(await makeUser({ luckycoins: 100 }), 10);
		expect((await settleDueRounds(new Date())).settled).toBe(0);
		expect(await CasinoTableRoundModel.countDocuments()).toBe(1);
	});

	test("with every page closed, the job alone pays the round once", async () => {
		const user = await makeUser({ luckycoins: 100 });
		await roundThatCrashesAt(231);
		await betOn(user, 10, 200);
		await flownFor(60_000, 231);
		await fireTogether(endCrashJob);
		expect(await coinsOf(user)).toBe(110);
		expect(await ledgerOf(user)).toHaveLength(2);
		expect(await CasinoTableRoundModel.countDocuments(OPEN)).toBe(1);
	});

	test("with no job running, the next visitor's read ends a crashed round", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const number = await roundThatCrashesAt(231);
		await betOn(user, 10, 200);
		await flownFor(60_000, 231);
		clearCache();
		const view = await getTable("scrap", null);
		expect(view.last[0]).toEqual({ crash: 231, number });
		expect(view.round.number).toBeGreaterThan(number);
		expect(await coinsOf(user)).toBe(110);
	});

	test("ends at the same moment pay once", async () => {
		const user = await makeUser({ luckycoins: 100 });
		await roundThatCrashesAt(231);
		await betOn(user, 10, 200);
		const at = later();
		const runs = await Promise.all([1, 2, 3, 4].map(() => settleDueRounds(at)));
		expect(runs.reduce((sum, run) => sum + run.settled, 0)).toBe(1);
		expect(await coinsOf(user)).toBe(110);
	});

	test("stopped in the middle of paying, nobody is paid; the next run pays all once", async () => {
		const a = await makeUser({ luckycoins: 100 });
		const b = await makeUser({ luckycoins: 100 });
		await roundThatCrashesAt(231);
		await betOn(a, 10, 200);
		await betOn(b, 20, 200);
		// The first cash-out is paid, the entry of the second one fails.
		armed = failOnCall(LedgerEntryModel, "insertMany", 2);
		const at = later();
		expect((await settleDueRounds(at)).failed).toHaveLength(1);
		armed.restore();
		expect(await coinsOf(a)).toBe(90);
		expect(await coinsOf(b)).toBe(80);
		expect(await CasinoTableSeatModel.countDocuments({ status: "open" })).toBe(
			2
		);

		expect((await settleDueRounds(at)).settled).toBe(1);
		expect((await settleDueRounds(at)).settled).toBe(0);
		expect(await coinsOf(a)).toBe(110);
		expect(await coinsOf(b)).toBe(120);
	});

	test("a cash-out that stops halfway leaves the bet in, and works again", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const number = await roundThatCrashesAt(500);
		await betOn(user, 10);
		const at = await inFlight(crashTimeOf(200));
		armed = failOnCall(LedgerEntryModel, "insertMany");
		await expect(cashOutAt(user, number, at)).rejects.toThrow("failpoint");
		armed.restore();
		expect(await coinsOf(user)).toBe(90);
		expect((await CasinoTableSeatModel.findOne().lean())?.status).toBe("open");
		await cashOutAt(user, number, at);
		expect(await coinsOf(user)).toBe(110);
	});
});

describe("a restart in the middle of a round", () => {
	test("gives a bet without an automatic cash-out back, and plays the others", async () => {
		const byHand = await makeUser({ luckycoins: 100 });
		const reached = await makeUser({ luckycoins: 100 });
		const missed = await makeUser({ luckycoins: 100 });
		const out = await makeUser({ luckycoins: 100 });
		const number = await roundThatCrashesAt(231);
		await betOn(byHand, 10);
		await betOn(reached, 10, 200);
		await betOn(missed, 10, 300);
		await betOn(out, 10);
		await cashOutAt(out, number, await inFlight(crashTimeOf(150)));

		// The server was away while the round crashed.
		const back = await inFlight(crashTimeOf(231) + 20_000);
		expect((await settleDueRounds(later(), back)).settled).toBe(1);
		expect((await settleDueRounds(later(), back)).settled).toBe(0);
		expect(await coinsOf(byHand)).toBe(100);
		expect(await ledgerOf(byHand)).toEqual([
			["casino.crash.stake", -10],
			["casino.crash.returned", 10],
		]);
		expect(await coinsOf(reached)).toBe(110);
		expect(await coinsOf(missed)).toBe(90);
		expect(await coinsOf(out)).toBe(105);
		const own = await getOwnRounds(byHand.id, undefined, 10);
		expect(own.items[0]?.status).toBe("refunded");
		expect(own.items[0]?.crash).toBeNull();
		expect(
			await NotificationModel.countDocuments({ type: "crash.refunded" })
		).toBe(1);
		const round = await CasinoTableRoundModel.findOne({ number }).lean();
		expect(round?.status).toBe("settled");
		expect(round?.payout).toBe(35);
	});

	test("also when it came back too late to press the button", async () => {
		const user = await makeUser({ luckycoins: 100 });
		await roundThatCrashesAt(500);
		await betOn(user, 10);
		const back = await inFlight(crashTimeOf(500) - 1000);
		await settleDueRounds(later(), back);
		expect(await coinsOf(user)).toBe(100);
	});

	test("a round with time left after it, or that took off after it, is played", async () => {
		const user = await makeUser({ luckycoins: 100 });
		await roundThatCrashesAt(2000);
		await betOn(user, 10);
		await settleDueRounds(later(), await inFlight(1000));
		expect(await coinsOf(user)).toBe(90);

		await roundThatCrashesAt(100);
		await betOn(user, 10);
		const before = new Date((await takeoffTime()) - 1000);
		await settleDueRounds(later(), before);
		expect(await coinsOf(user)).toBe(80);

		await roundThatCrashesAt(100);
		await betOn(user, 10);
		await settleDueRounds(later(), UP_LONG);
		expect(await coinsOf(user)).toBe(70);
	});
});

describe("the weekly reset", () => {
	test("gives every open bet back once and says so", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const number = await roundThatCrashesAt(500);
		await betOn(user, 10, 200);
		await Promise.all([returnHeldCoins(), returnHeldCoins()]);
		await returnHeldCoins();
		expect(await coinsOf(user)).toBe(100);
		expect(await ledgerOf(user)).toEqual([
			["casino.crash.stake", -10],
			["casino.crash.returned", 10],
		]);
		expect(await codeOf(cashOutAt(user, number, later()))).toBe("ROUND_OVER");
		expect((await settleDueRounds(later())).settled).toBe(0);
		expect(await coinsOf(user)).toBe(100);
		expect(
			await NotificationModel.countDocuments({ recipientId: user.userId })
		).toBe(1);
	});

	test("does not pay a player twice who is out already", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const number = await roundThatCrashesAt(500);
		await betOn(user, 10);
		await cashOutAt(user, number, await inFlight(crashTimeOf(200)));
		await returnHeldCoins();
		expect(await coinsOf(user)).toBe(110);
	});

	test("ends a round that crashed instead of giving it back", async () => {
		const user = await makeUser({ luckycoins: 100 });
		await roundThatCrashesAt(231);
		await betOn(user, 10, 300);
		await flownFor(60_000, 231);
		await returnHeldCoins();
		expect(await coinsOf(user)).toBe(90);
	});
});
