// Smissmas Sleigh Run against a real replica set: the December window by the
// server's clock, the replay that decides a finish, bests and XP counted once,
// and boards of their own for every day and every December.
import { beforeEach, describe, expect, test } from "bun:test";
import { ARCADE_PLAY_RULES } from "@hype/contracts/arcade-play";
import type { SleighStartInput } from "@hype/contracts/sleigh";
import { flyRun } from "@hype/contracts/sleigh-pilot";
import { resultOf, sleighMs } from "@hype/contracts/sleigh-replay";
import { SLEIGH_LIMITS } from "@hype/contracts/sleigh-rules";
import { sleighDay, sleighDaySeed } from "@hype/contracts/sleigh-season";
import { SleighBestModel, SleighRunModel } from "@hype/db";

import { type Oid, race, setupTestDb } from "../commerce/test-helpers";
import { player } from "../farm/test-helpers";
import { SEASON, sleighLeaderboard } from "./board";
import { finishSleigh, startSleigh } from "./runs";

setupTestDb("sleigh");
beforeEach(async () => {
	await Promise.all([
		SleighRunModel.deleteMany({}),
		SleighBestModel.deleteMany({}),
	]);
});

const NOW = new Date("2026-12-25T10:00:00Z");
const TODAY = sleighDay(NOW);
const FREE: SleighStartInput = { mode: "free" };
const daily = (now: Date): SleighStartInput => ({
	day: sleighDay(now),
	mode: "daily",
});
const later = (from: Date, ms: number) => new Date(from.getTime() + ms);

/** Starts today's route at `now` and hands it in when it is over. */
async function run(userId: string, now = NOW, ticks?: number) {
	const issued = await startSleigh(userId, daily(now), { now });
	const { game, moves } = flyRun(issued.seed, ticks);
	const result = await finishSleigh(userId, issued.id, moves, {
		now: later(now, sleighMs(moves.ticks)),
	});
	return { game, id: issued.id, result };
}

/** A best on a board, put there by hand. */
const best = (userId: Oid, day: number, score: number, minutes = 0) =>
	SleighBestModel.create({
		day,
		delivered: 10,
		perfect: 5,
		reachedAt: later(NOW, minutes * 60_000),
		runId: userId,
		score,
		userId,
		year: 2026,
	});

describe("December only", () => {
	const closed = { code: "SLEIGH_SEASON_CLOSED", status: 409 };
	const start = async (time: string) => {
		const p = await player();
		return await startSleigh(p.id, FREE, { now: new Date(time) });
	};

	test("closed on 30 November and from 1 January", async () => {
		await expect(start("2026-11-30T23:59:59Z")).rejects.toMatchObject(closed);
		await expect(start("2027-01-01T00:00:00Z")).rejects.toMatchObject(closed);
	});

	test("open from 1 December to the end of the 31st, every year", async () => {
		expect(await start("2026-12-01T00:00:00Z")).toMatchObject({ year: 2026 });
		expect(await start("2026-12-31T23:59:59Z")).toMatchObject({ year: 2026 });
		expect(await start("2027-12-01T00:00:00Z")).toMatchObject({ year: 2027 });
	});

	test("a run started in time still counts after midnight", async () => {
		const p = await player();
		const now = new Date("2026-12-31T23:59:30Z");
		const { result } = await run(p.id, now);
		expect(result.newBest).toBe(true);
		const board = await sleighLeaderboard(p.id, {
			now: new Date("2027-01-01T00:05:00Z"),
		});
		expect(board).toMatchObject({ open: false, today: null, year: 2026 });
		expect(board.season.me).toMatchObject({ rank: 1, score: result.score });
	});

	test("next December opens with empty boards, and this one stays", async () => {
		const p = await player();
		const { result } = await run(p.id);
		const now = new Date("2027-12-01T00:00:00Z");
		const next = await sleighLeaderboard(p.id, { now });
		expect(next).toMatchObject({
			champions: [{ score: result.score, year: 2026 }],
			open: true,
			season: { me: null, rows: [] },
			today: { me: null, rows: [] },
			year: 2027,
			years: [2027, 2026],
		});
		const last = await sleighLeaderboard(p.id, { now, year: 2026 });
		expect(last.season.rows).toHaveLength(1);
	});
});

describe("starting", () => {
	test("everyone gets the same route today, a free run its own", async () => {
		const p = await player();
		const now = NOW;
		expect(await startSleigh(p.id, daily(NOW), { now })).toMatchObject({
			day: TODAY,
			seed: sleighDaySeed(TODAY),
		});
		expect(await startSleigh(p.id, FREE, { now })).toMatchObject({
			day: null,
			mode: "free",
		});
		await expect(
			startSleigh(p.id, { day: TODAY + 1, mode: "daily" }, { now })
		).rejects.toMatchObject({ code: "SLEIGH_DAY_CLOSED", status: 409 });
	});
});

describe("finishing", () => {
	test("the server's own count is what is stored and paid", async () => {
		const p = await player();
		const { game, result } = await run(p.id);
		expect(result).toMatchObject({
			...resultOf(game),
			dailyBest: game.score,
			newBest: true,
			place: { season: 1, today: 1 },
			seasonBest: game.score,
		});
		const { actions, maxRun } = ARCADE_PLAY_RULES.sleigh;
		expect(result.play?.xpToday).toBe(
			Math.min(maxRun, game.delivered * actions.delivery)
		);
	});

	test("a worse run keeps the best, a free run counts for December", async () => {
		const p = await player();
		const good = await run(p.id);
		const short = await run(p.id, NOW, 1500);
		expect(short.result).toMatchObject({
			dailyBest: good.result.score,
			newBest: false,
		});
		const other = await player();
		const issued = await startSleigh(other.id, FREE, { now: NOW });
		const { moves } = flyRun(issued.seed, 1500);
		expect(
			await finishSleigh(other.id, issued.id, moves, {
				now: later(NOW, sleighMs(moves.ticks)),
			})
		).toMatchObject({ dailyBest: null, place: { season: 2, today: null } });
	});

	test("the same finish many times at once counts and pays once", async () => {
		const p = await player();
		const issued = await startSleigh(p.id, daily(NOW), { now: NOW });
		const { moves } = flyRun(issued.seed);
		const now = later(NOW, sleighMs(moves.ticks));
		const { ok } = await race(4, () =>
			finishSleigh(p.id, issued.id, moves, { now })
		);
		expect(ok).toHaveLength(1);
		expect(await SleighBestModel.countDocuments({ userId: p.userId })).toBe(2);
	});
});

describe("refusals", () => {
	test("a flight longer than the time since the start, for good", async () => {
		const p = await player();
		const issued = await startSleigh(p.id, daily(NOW), { now: NOW });
		const { moves } = flyRun(issued.seed);
		const ms = sleighMs(moves.ticks);
		const refused = { code: "SLEIGH_REPLAY_REJECTED", status: 422 };
		await expect(
			finishSleigh(p.id, issued.id, moves, {
				now: later(NOW, ms - SLEIGH_LIMITS.lateStartMs - 1000),
			})
		).rejects.toMatchObject({ ...refused, details: { reason: "too-long" } });
		await expect(
			finishSleigh(p.id, issued.id, moves, { now: later(NOW, ms) })
		).rejects.toMatchObject(refused);
		expect(await SleighBestModel.countDocuments({})).toBe(0);
	});

	test("someone else's run, an unknown one and an old one", async () => {
		const p = await player();
		const other = await player();
		const issued = await startSleigh(p.id, FREE, { now: NOW });
		const none = { steers: [], throws: [], ticks: 0 };
		await expect(
			finishSleigh(other.id, issued.id, none, { now: NOW })
		).rejects.toMatchObject({ code: "SLEIGH_RUN_NOT_YOURS", status: 403 });
		await expect(
			finishSleigh(p.id, String(p.userId), none, { now: NOW })
		).rejects.toMatchObject({ code: "SLEIGH_RUN_NOT_FOUND", status: 404 });
		await expect(
			finishSleigh(p.id, issued.id, none, {
				now: later(NOW, SLEIGH_LIMITS.runTtlMs + 1000),
			})
		).rejects.toMatchObject({ code: "SLEIGH_RUN_EXPIRED" });
	});
});

describe("the boards", () => {
	test("best first, the earlier run wins a tie, and everyone sees them", async () => {
		const [a, b, c] = [await player(), await player(), await player()];
		await best(a.userId, SEASON, 500, 5);
		await best(b.userId, SEASON, 900);
		await best(c.userId, SEASON, 500, 1);
		await best(a.userId, TODAY, 500);
		await best(b.userId, TODAY - 1, 900);
		const board = await sleighLeaderboard(a.id, { now: NOW });
		expect(board.season.rows.map(({ score }) => score)).toEqual([
			900, 500, 500,
		]);
		expect(board.season.me).toMatchObject({ rank: 3, score: 500 });
		expect(board.today?.rows).toHaveLength(1);
		const guest = await sleighLeaderboard(null, { now: NOW });
		expect(guest.season).toMatchObject({ me: null });
		expect(guest.season.rows).toHaveLength(3);
	});
});
