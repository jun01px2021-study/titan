// Farm defence against a real replica set: runs the server issues, the replay
// that decides a finish, the goals of the daily challenge paid once, the
// weekly limit, and the leaderboard order.
import { beforeEach, describe, expect, test } from "bun:test";
import { ARCADE_PLAY_RULES } from "@hype/contracts/arcade-play";
import { FARM_RULES, farmWeek } from "@hype/contracts/farm-catalog";
import type { DefenceStartInput } from "@hype/contracts/farm-defence";
import {
	DEFENCE_GOALS,
	DEFENCE_LIMITS,
	defenceDaySeed,
} from "@hype/contracts/farm-defence-rules";
import {
	FarmDefenceBestModel,
	FarmDefenceRunModel,
	FarmWeekModel,
} from "@hype/db";

import { type Oid, race, setupTestDb } from "../commerce/test-helpers";
import { defenceLeaderboard } from "./defence-board";
import { ALL_TIME, finishDefence, startDefence } from "./defence-runs";
import { playDefence } from "./defence-test-helpers";
import { creditsOf, ledger, player, plotOf, UNLUCKY } from "./test-helpers";

setupTestDb("farm-defence");
beforeEach(async () => {
	await Promise.all([
		FarmDefenceRunModel.deleteMany({}),
		FarmDefenceBestModel.deleteMany({}),
	]);
});

/** 24 December 2026, 10:00 UTC: challenge 1. */
const NOW = new Date(Date.UTC(2026, 11, 24, 10));
const DAILY: DefenceStartInput = { day: 1, mode: "daily" };
const FREE: DefenceStartInput = { mode: "free" };
const after = (ms: number) => new Date(NOW.getTime() + ms);
const cents = (goals: number) =>
	DEFENCE_GOALS.slice(0, goals).reduce((sum, g) => sum + g.creditsCents, 0);

/** Starts a run at NOW and finishes it when its fight is over. */
async function run(userId: string, input: DefenceStartInput, waves: number) {
	const issued = await startDefence(userId, input, { now: NOW });
	const played = playDefence(issued.seed, issued.day, waves);
	return await finishDefence(userId, issued.id, played.input, {
		now: after(played.ms),
		rng: UNLUCKY,
	});
}

/** A finished run of `waves` waves on a board, put there by hand. */
const best = (
	userId: Oid,
	day: number,
	waves: number,
	destroyed: number,
	minutes = 0
) =>
	FarmDefenceBestModel.create({
		day,
		destroyed,
		reachedAt: after(minutes * 60_000),
		runId: userId,
		userId,
		waves,
	});

describe("starting", () => {
	test("a daily run gets the day's waves, a free run its own", async () => {
		const p = await player();
		expect(await startDefence(p.id, DAILY, { now: NOW })).toMatchObject({
			day: 1,
			mode: "daily",
			seed: defenceDaySeed(1),
		});
		expect(await startDefence(p.id, FREE, { now: NOW })).toMatchObject({
			day: null,
			mode: "free",
		});
	});

	test("another day's challenge is closed", async () => {
		const p = await player();
		await expect(
			startDefence(p.id, { day: 2, mode: "daily" }, { now: NOW })
		).rejects.toMatchObject({ code: "DEFENCE_DAY_CLOSED", status: 409 });
	});
});

describe("finishing", () => {
	test("stores what the replay says and pays the first goal and XP", async () => {
		const p = await player();
		const result = await run(p.id, DAILY, 5);
		expect(result).toMatchObject({
			goals: {
				cappedCents: 0,
				creditsCents: cents(1),
				reached: 1,
				seeds: [],
			},
			newBest: true,
			waves: 5,
		});
		expect(result.daily).toEqual({ destroyed: result.destroyed, waves: 5 });
		expect(result.allTime).toEqual(result.daily);
		expect(result.play?.xpToday).toBe(5 * ARCADE_PLAY_RULES.farm.actions.wave);
		expect(await creditsOf(p.userId)).toBe(cents(1));
		expect(await ledger(p.userId, "farm.defence")).toHaveLength(1);
	});

	test("a goal is paid once a day; a better run pays only the next ones", async () => {
		const p = await player();
		await run(p.id, DAILY, 5);
		const same = await run(p.id, DAILY, 6);
		expect(same).toMatchObject({
			goals: { creditsCents: 0, reached: 0, seeds: [] },
			newBest: true,
		});
		const better = await run(p.id, DAILY, 15);
		expect(better.goals).toEqual({
			cappedCents: 0,
			creditsCents: cents(3) - cents(1),
			reached: 2,
			seeds: ["pumpkin", "pumpkin"],
		});
		expect(await creditsOf(p.userId)).toBe(cents(3));
		// The seeds are in the bag of the farm, which this run created.
		expect((await plotOf(p.userId))?.seeds).toMatchObject({
			pumpkin: 2,
			squash: 1,
		});
		const worse = await run(p.id, DAILY, 5);
		expect(worse).toMatchObject({ daily: { waves: 15 }, newBest: false });
		expect(await creditsOf(p.userId)).toBe(cents(3));
	});

	test("the weekly limit of the arcade holds the credits back", async () => {
		const p = await player();
		await FarmWeekModel.create({
			paidCents: FARM_RULES.weeklyCapCents - 30,
			userId: p.userId,
			week: farmWeek(NOW),
		});
		expect((await run(p.id, DAILY, 5)).goals).toMatchObject({
			cappedCents: cents(1) - 30,
			creditsCents: 30,
		});
		const full = await player();
		await FarmWeekModel.create({
			paidCents: FARM_RULES.weeklyCapCents,
			userId: full.userId,
			week: farmWeek(NOW),
		});
		expect((await run(full.id, DAILY, 5)).goals.creditsCents).toBe(0);
		expect(await ledger(full.userId, "farm.defence")).toHaveLength(0);
	});

	test("a free run pays no goal and counts for all time only", async () => {
		const p = await player();
		const issued = await startDefence(p.id, FREE, { now: NOW });
		// The waves of a free run are random: play known ones instead.
		await FarmDefenceRunModel.updateOne(
			{ _id: issued.id },
			{ $set: { seed: defenceDaySeed(1) } }
		);
		const played = playDefence(defenceDaySeed(1), null, 5);
		const result = await finishDefence(p.id, issued.id, played.input, {
			now: after(played.ms),
		});
		expect(result).toMatchObject({
			daily: null,
			goals: { creditsCents: 0, reached: 0 },
			waves: 5,
		});
		expect(await creditsOf(p.userId)).toBe(0);
		const rows = await FarmDefenceBestModel.find({ userId: p.userId }).lean();
		expect(rows.map((row) => row.day)).toEqual([ALL_TIME]);
	});

	test("the same finish many times at once counts and pays once", async () => {
		const p = await player();
		const issued = await startDefence(p.id, DAILY, { now: NOW });
		const played = playDefence(issued.seed, issued.day, 5);
		const { ok } = await race(4, () =>
			finishDefence(p.id, issued.id, played.input, { now: after(played.ms) })
		);
		expect(ok).toHaveLength(1);
		expect(await creditsOf(p.userId)).toBe(cents(1));
		expect(await ledger(p.userId, "farm.defence")).toHaveLength(1);
	});

	test("two good runs that end together pay each goal once", async () => {
		const p = await player();
		const issued = await Promise.all([
			startDefence(p.id, DAILY, { now: NOW }),
			startDefence(p.id, DAILY, { now: NOW }),
		]);
		const played = playDefence(defenceDaySeed(1), 1, 5);
		await Promise.allSettled(
			issued.map(({ id }) =>
				finishDefence(p.id, id, played.input, { now: after(played.ms) })
			)
		);
		expect(await creditsOf(p.userId)).toBe(cents(1));
	});
});

describe("refusals", () => {
	test("a fight longer than the time since the start is refused for good", async () => {
		const p = await player();
		const issued = await startDefence(p.id, DAILY, { now: NOW });
		const played = playDefence(issued.seed, issued.day, 5);
		const early = after(played.ms - DEFENCE_LIMITS.lateStartMs - 1000);
		const refused = { code: "DEFENCE_REPLAY_REJECTED", status: 422 };
		await expect(
			finishDefence(p.id, issued.id, played.input, { now: early })
		).rejects.toMatchObject({ ...refused, details: { reason: "too-long" } });
		await expect(
			finishDefence(p.id, issued.id, played.input, { now: after(played.ms) })
		).rejects.toMatchObject(refused);
		expect(await creditsOf(p.userId)).toBe(0);
	});

	test("orders the scrap would not pay for are refused", async () => {
		const p = await player();
		const issued = await startDefence(p.id, DAILY, { now: NOW });
		const orders = Array.from({ length: 6 }, (_, tile) => ({
			act: "plant" as const,
			crop: "peppers" as const,
			lane: 0,
			tick: 0,
			tile,
		}));
		await expect(
			finishDefence(
				p.id,
				issued.id,
				{ orders, ticks: 10 },
				{ now: after(5000) }
			)
		).rejects.toMatchObject({
			code: "DEFENCE_REPLAY_REJECTED",
			details: { reason: "bad-order" },
		});
		expect(await FarmDefenceBestModel.countDocuments({})).toBe(0);
	});

	test("an old run, someone else's and an unknown one", async () => {
		const p = await player();
		const other = await player();
		const issued = await startDefence(p.id, DAILY, { now: NOW });
		const input = { orders: [], ticks: 0 };
		await expect(
			finishDefence(other.id, issued.id, input, { now: NOW })
		).rejects.toMatchObject({ code: "DEFENCE_RUN_NOT_YOURS", status: 403 });
		await expect(
			finishDefence(p.id, String(p.userId), input, { now: NOW })
		).rejects.toMatchObject({ code: "DEFENCE_RUN_NOT_FOUND", status: 404 });
		await expect(
			finishDefence(p.id, issued.id, input, {
				now: after(DEFENCE_LIMITS.runTtlMs + 1),
			})
		).rejects.toMatchObject({ code: "DEFENCE_RUN_EXPIRED", status: 410 });
	});
});

describe("the leaderboard", () => {
	test("more waves first, then more robots, then the earlier run", async () => {
		const [a, b, c, d] = await Promise.all([
			player(),
			player(),
			player(),
			player(),
		]);
		await best(a.userId, 1, 9, 80, 5);
		await best(b.userId, 1, 9, 90, 9);
		await best(c.userId, 1, 9, 80, 1);
		await best(d.userId, ALL_TIME, 12, 150);
		const board = await defenceLeaderboard(a.id, NOW);
		expect(board.day).toBe(1);
		expect(board.today.rows.map((r) => r.player.steamId)).toEqual([
			b.steamId,
			c.steamId,
			a.steamId,
		]);
		expect(board.today.me).toMatchObject({ destroyed: 80, rank: 3, waves: 9 });
		expect(board.allTime.me).toBeNull();
		expect(board.allTime.rows).toHaveLength(1);
		expect((await defenceLeaderboard(null, NOW)).today.me).toBeNull();
	});
});
