// The bingo draw (#220): it goes on after a restart, pays each prize once
// whatever runs twice or stops in the middle, and only ever adds the fixed
// coins of the house.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";

import {
	BINGO_BALL_MS,
	BINGO_EVERY_MS,
	BINGO_FREE_CELL,
	BINGO_HOUSE_COINS,
	BINGO_LAST_CALL_MS,
	BINGO_NUMBERS,
} from "@hype/contracts/bingo-rules";
import {
	CasinoTableRoundModel,
	CasinoTableSeatModel,
	DelayedJobModel,
	GameServerModel,
	LedgerEntryModel,
	NotificationModel,
	RconCommandModel,
} from "@hype/db";

import { drawBingoJob } from "../../jobs/bingo-draw";
import { fireTogether } from "../../jobs/test-helpers";
import { type ArmedFailpoint, failOnCall } from "../market/testing/failpoint";
import { clearCache } from "../stats/cache";
import { buyBingoCards, ensureBingoRound } from "./bingo";
import { runDueBingo } from "./bingo-draw";
import { getBingo, getBingoHistory, verifyBingo } from "./bingo-views";
import {
	clearCollections,
	makeUser,
	profileOf,
	setupTestDb,
	type TestUser,
} from "./test-helpers";

let armed: ArmedFailpoint | null = null;

setupTestDb("bingo_draw");
beforeEach(async () => {
	await clearCollections();
	await DelayedJobModel.deleteMany({});
	await GameServerModel.create({ address: "203.0.113.30:27015" });
});
afterEach(() => {
	armed?.restore();
	armed = null;
});

/** A card whose columns start `shift` numbers into their range (0, 5 or 10). */
const cardAt = (shift: number): number[] =>
	Array.from({ length: 25 }, (_, cell) =>
		cell === BINGO_FREE_CELL
			? 0
			: (cell % 5) * 15 + Math.floor(cell / 5) + 1 + shift
	);
const LOW = cardAt(0);
const HIGH = cardAt(5);
const TOP = cardAt(10);
/** LOW row by row, then the rest: a line at 5 numbers, a full card at 24. */
const FIRST = LOW.filter((number) => number > 0);
const LOW_FIRST = [
	...FIRST,
	...Array.from({ length: BINGO_NUMBERS }, (_, i) => i + 1).filter(
		(number) => !FIRST.includes(number)
	),
];
const FULL_BALL = 24;

const OPEN = { game: "bingo", status: "open" } as const;

const coinsOf = async (user: TestUser) =>
	(await profileOf(user.id))?.luckycoins;

const allCoins = async (users: TestUser[]) => {
	const coins = await Promise.all(users.map(coinsOf));
	return coins.reduce<number>((sum, amount) => sum + (amount ?? 0), 0);
};

const chatLines = async () =>
	(await RconCommandModel.find({}).sort({ _id: 1 }).lean()).map((row) =>
		JSON.stringify(row)
	);

/** `count` cards for a player, all with the numbers `cells`. */
async function play(user: TestUser, count: number, cells: number[]) {
	const { _id, number } = await ensureBingoRound();
	await buyBingoCards(user.id, { cards: count, round: number });
	await CasinoTableSeatModel.updateOne(
		{ roundId: _id, userId: user.userId },
		{ $set: { "bingo.$[].cells": cells } }
	);
}

/** The open draw calls LOW's numbers first. */
const lowFirst = () =>
	CasinoTableRoundModel.updateOne(OPEN, {
		$set: { result: LOW_FIRST.join(",") },
	});

/** Run what the open draw waits for next; its time is over at that moment. */
async function next() {
	const { closesAt } = await ensureBingoRound();
	return await runDueBingo(closesAt);
}

/** From the sale to the last number, not paid yet. */
async function startDraw() {
	await next();
	await next();
	return await ensureBingoRound();
}

/** The open draw began `ms` ago, as after a restart of the servers. */
const beganAgo = (ms: number, closesIn = -1000) =>
	CasinoTableRoundModel.updateOne(OPEN, {
		$set: {
			closesAt: new Date(Date.now() + closesIn),
			startsAt: new Date(Date.now() - ms),
		},
	});

/** Three players, one of them with the winning card. */
async function threePlayers() {
	const winner = await makeUser({ luckycoins: 100 }, "Winner");
	const others = [
		await makeUser({ luckycoins: 100 }, "Second"),
		await makeUser({ luckycoins: 100 }, "Third"),
	];
	await play(winner, 2, LOW);
	for (const other of others) {
		// biome-ignore lint/performance/noAwaitInLoops: seats in a fixed order
		await play(other, 1, HIGH);
	}
	await lowFirst();
	return { others, winner };
}

describe("the steps of a draw", () => {
	test("last call, start, numbers, prizes, and the next draw opens", async () => {
		const { winner } = await threePlayers();
		const sale = await ensureBingoRound();
		expect(sale.startsAt.getTime() - sale.closesAt.getTime()).toBe(
			BINGO_LAST_CALL_MS
		);
		expect((await runDueBingo(new Date())).moved).toBe(0);

		expect((await next()).moved).toBe(1);
		expect((await ensureBingoRound()).closesAt).toEqual(sale.startsAt);
		expect((await next()).moved).toBe(1);
		const running = await ensureBingoRound();
		expect(running.phase).toBe("playing");
		expect(running.closesAt.getTime() - running.startsAt.getTime()).toBe(
			FULL_BALL * BINGO_BALL_MS
		);

		expect(await next()).toEqual({ failed: [], moved: 1 });
		const after = await ensureBingoRound();
		expect(after.number).toBeGreaterThan(sale.number);
		expect(after.phase).toBe("betting");
		// 5 coins were paid, the house adds 30: 35 for one player.
		expect(await coinsOf(winner)).toBe(100 - 5 + 5 + BINGO_HOUSE_COINS);
	});

	test("one line a minute before the draw, one with the winners", async () => {
		await threePlayers();
		await next();
		const [call, ...none] = await chatLines();
		expect(none).toEqual([]);
		expect(call).toContain("Bingo starts in one minute: 3 players");
		expect(call).toContain("35 Lucky Coins in the pot");
		await next();
		expect(await chatLines()).toHaveLength(1);
		await next();
		const lines = await chatLines();
		expect(lines).toHaveLength(2);
		expect(lines[1]).toContain("Winner");
		expect(lines[1]).toContain("27 Lucky Coins");
		expect(lines[1]).toContain("8 Lucky Coins");
	});

	test("with two players the servers hear nothing and the house adds nothing", async () => {
		const a = await makeUser({ luckycoins: 100 });
		const b = await makeUser({ luckycoins: 100 });
		await play(a, 2, LOW);
		await play(b, 2, HIGH);
		await lowFirst();
		await startDraw();
		await next();
		expect(await chatLines()).toEqual([]);
		expect(await coinsOf(a)).toBe(105);
		expect(await coinsOf(b)).toBe(95);
	});

	test("a draw without cards waits for the next half hour and pays nobody", async () => {
		const before = await ensureBingoRound();
		await next();
		await next();
		const after = await ensureBingoRound();
		expect(after.number).toBe(before.number);
		expect(after.phase).toBe("betting");
		expect(after.startsAt.getTime() - before.startsAt.getTime()).toBe(
			BINGO_EVERY_MS
		);
		expect(await LedgerEntryModel.countDocuments()).toBe(0);
		expect(await chatLines()).toEqual([]);
	});
});

describe("the prizes", () => {
	test("a player alone with a free card wins nothing", async () => {
		const user = await makeUser({ luckycoins: 100 });
		await play(user, 1, LOW);
		await lowFirst();
		await startDraw();
		expect((await next()).moved).toBe(1);
		expect(await coinsOf(user)).toBe(100);
		expect(await LedgerEntryModel.countDocuments()).toBe(0);
		expect(await NotificationModel.countDocuments()).toBe(0);
		const { mineLast } = await getBingo(user.id);
		expect(mineLast?.payout).toBe(0);
	});

	test("players on the same number share, two cards of one count once", async () => {
		const a = await makeUser({ luckycoins: 100 });
		const b = await makeUser({ luckycoins: 100 });
		const c = await makeUser({ luckycoins: 100 });
		await play(a, 2, LOW);
		await play(b, 1, LOW);
		await play(c, 1, HIGH);
		await lowFirst();
		await startDraw();
		await next();
		// Pot 35: 8 for the line, 27 for the card. The odd coin is the first's.
		expect(await coinsOf(a)).toBe(100 - 5 + 4 + 14);
		expect(await coinsOf(b)).toBe(100 + 4 + 13);
		expect(await coinsOf(c)).toBe(100);
		const { last } = await getBingo(null);
		expect(last?.line.winners).toBe(2);
		expect(last?.full.winners).toBe(2);
		expect(last?.pot).toEqual({
			full: 27,
			house: BINGO_HOUSE_COINS,
			line: 8,
			total: 35,
		});
	});

	test("line and card can go to different players", async () => {
		const line = await makeUser({ luckycoins: 100 });
		const full = await makeUser({ luckycoins: 100 });
		const none = await makeUser({ luckycoins: 100 });
		await play(line, 1, HIGH);
		await play(full, 1, LOW);
		await play(none, 1, TOP);
		const order = [...new Set([...HIGH.slice(0, 5), ...LOW_FIRST])];
		await CasinoTableRoundModel.updateOne(OPEN, {
			$set: { result: order.join(",") },
		});
		await startDraw();
		await next();
		expect(await coinsOf(line)).toBe(107);
		expect(await coinsOf(full)).toBe(123);
		expect(await coinsOf(none)).toBe(100);
	});

	test("a draw makes no coins but the house's part", async () => {
		const users = await Promise.all(
			Array.from({ length: 6 }, () => makeUser({ luckycoins: 100 }))
		);
		const { number } = await ensureBingoRound();
		for (const [index, user] of users.entries()) {
			// biome-ignore lint/performance/noAwaitInLoops: seats in a fixed order
			await buyBingoCards(user.id, { cards: (index % 5) + 1, round: number });
		}
		const { closesAt, number: open } = await startDraw();
		expect(open).toBe(number);
		expect((await runDueBingo(closesAt)).moved).toBe(1);
		expect(await allCoins(users)).toBe(600 + BINGO_HOUSE_COINS);
	});
});

describe("once, whatever happens", () => {
	test("runs at the same moment pay once", async () => {
		const { winner } = await threePlayers();
		const { closesAt } = await startDraw();
		const runs = await Promise.all(
			[1, 2, 3, 4].map(() => runDueBingo(closesAt))
		);
		expect(runs.reduce((sum, run) => sum + run.moved, 0)).toBe(1);
		expect(await coinsOf(winner)).toBe(130);
		expect(await CasinoTableRoundModel.countDocuments(OPEN)).toBe(1);
		expect(
			await NotificationModel.countDocuments({ recipientId: winner.userId })
		).toBe(1);
		// The last call and the winners, each said once.
		expect(await chatLines()).toHaveLength(2);
	});

	test("the queue, the backstop and a run without a lock pay once", async () => {
		const { winner } = await threePlayers();
		await startDraw();
		await beganAgo(FULL_BALL * BINGO_BALL_MS);
		await fireTogether(drawBingoJob);
		expect(await coinsOf(winner)).toBe(130);
	});

	test("stopped in the middle of paying, nobody is paid; the next run pays all once", async () => {
		const { others, winner } = await threePlayers();
		const [second] = others as [TestUser, TestUser];
		await CasinoTableSeatModel.updateOne(
			{ userId: second.userId },
			{ $set: { "bingo.$[].cells": LOW } }
		);
		const { closesAt } = await startDraw();
		// The first winner is paid, the entry of the second one fails.
		armed = failOnCall(LedgerEntryModel, "insertMany", 2);
		expect((await runDueBingo(closesAt)).failed).toHaveLength(1);
		armed.restore();
		expect(await coinsOf(winner)).toBe(95);
		expect(await coinsOf(second)).toBe(100);
		expect(
			await CasinoTableSeatModel.countDocuments({ status: "settled" })
		).toBe(0);

		expect((await runDueBingo(closesAt)).moved).toBe(1);
		expect((await runDueBingo(closesAt)).moved).toBe(0);
		expect(await coinsOf(winner)).toBe(95 + 4 + 14);
		expect(await coinsOf(second)).toBe(100 + 4 + 13);
	});
});

describe("after a restart", () => {
	test("a running draw shows the numbers that are out by now", async () => {
		const { winner } = await threePlayers();
		await startDraw();
		await beganAgo(6 * BINGO_BALL_MS + 100, 60_000);
		clearCache();
		const { mine, round } = await getBingo(winner.id);
		expect(round.phase).toBe("draw");
		expect(round.drawn).toEqual(LOW_FIRST.slice(0, 7));
		expect(round.line?.ball).toBe(5);
		expect(round.line?.players.map(({ name }) => name)).toEqual(["Winner"]);
		expect(round.full).toBeNull();
		expect(mine?.cards).toHaveLength(2);
	});

	test("a draw that ended meanwhile is paid by the next visitor's read", async () => {
		const { winner } = await threePlayers();
		const { number } = await startDraw();
		await beganAgo(BINGO_EVERY_MS);
		clearCache();
		const { last, round } = await getBingo(null);
		expect(last?.number).toBe(number);
		expect(round.number).toBeGreaterThan(number);
		expect(await coinsOf(winner)).toBe(130);
		await runDueBingo();
		expect(await coinsOf(winner)).toBe(130);
	});

	test("a draw that missed its start runs from its first number", async () => {
		await threePlayers();
		await beganAgo(10 * 60_000);
		expect((await runDueBingo()).moved).toBe(1);
		clearCache();
		const { round } = await getBingo(null);
		expect(round.phase).toBe("draw");
		expect(round.drawn).toEqual(LOW_FIRST.slice(0, 1));
		// Too late for the last call.
		expect(await chatLines()).toEqual([]);
	});
});

describe("fairness", () => {
	test("the numbers stay secret while the draw is open", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const { hash, number } = await ensureBingoRound();
		await buyBingoCards(user.id, { cards: 3, round: number });
		expect((await getBingo(user.id)).round.drawn).toEqual([]);
		expect(await verifyBingo(hash)).toBeNull();
		await startDraw();
		expect(await verifyBingo(hash)).toBeNull();
		await next();

		const proof = await verifyBingo(hash);
		expect(proof?.matches).toBe(true);
		expect(proof?.computedHash).toBe(hash);
		expect(proof?.cardsMatch).toBe(true);
		expect(proof?.cards).toBe(3);
		expect(proof?.order).toHaveLength(BINGO_NUMBERS);
		const history = await getBingoHistory(undefined, 10);
		expect(history.items[0]?.drawn).toEqual(
			proof?.order.slice(0, proof.fullBall) as number[]
		);
	});

	test("a card that was swapped is found", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const { hash } = await ensureBingoRound();
		await play(user, 1, LOW);
		await startDraw();
		await next();
		expect((await verifyBingo(hash))?.cardsMatch).toBe(false);
	});
});
