// Smelting against a real replica set: one payment per request, one weekly cap
// with the farm however the payments race, and no ore burnt for nothing.
import { beforeEach, describe, expect, test } from "bun:test";
import { ARCADE_PLAY_RULES } from "@hype/contracts/arcade-play";
import { FARM_RULES } from "@hype/contracts/farm-catalog";
import {
	emptyLevels,
	MINE_GRAINS_MAX,
	MINE_RULES,
	mineBarPrice,
} from "@hype/contracts/mine-rules";
import { FarmWeekModel, MineModel, MineSmeltModel } from "@hype/db";

import { type Oid, setupTestDb } from "../commerce/test-helpers";
import { harvestFarm } from "../farm/farm";
import {
	at,
	creditsOf,
	DAY_MS,
	ledger,
	opts,
	player,
	ripe,
	T0,
} from "../farm/test-helpers";
import { smeltOre } from "./smelt";

setupTestDb("mine-smelt");
beforeEach(async () => {
	await Promise.all([MineModel.deleteMany({}), MineSmeltModel.deleteMany({})]);
});

const CAP = FARM_RULES.weeklyCapCents;
const BAR = MINE_RULES.barCents;
const WEEK = "2026-11-30";

const richMine = (userId: Oid, fields: Record<string, unknown> = {}) =>
	MineModel.create({
		dugAt: T0,
		grains: MINE_GRAINS_MAX,
		hitsAt: T0,
		levels: emptyLevels(),
		userId,
		v: 1,
		...fields,
	});
const paidBefore = (userId: Oid, paidCents: number) =>
	FarmWeekModel.create({ paidCents, userId, week: WEEK });
const oreOf = async (userId: Oid) =>
	(await MineModel.findOne({ userId }).lean())?.grains ?? 0;

describe("smelting", () => {
	test("takes the ore and pays credits, XP and one ledger line", async () => {
		const p = await player();
		await richMine(p.userId);
		const result = await smeltOre(p.id, { bars: 3, from: 0 }, { now: T0 });
		expect(result).toMatchObject({
			bars: 3,
			creditsCents: 3 * BAR,
			grains: mineBarPrice(0, 3),
		});
		expect(result.play?.xp).toBe(3 * ARCADE_PLAY_RULES.mine.actions.smelt);
		expect(result.state.bars).toBe(3);
		expect(result.state.week.paidCents).toBe(3 * BAR);
		expect(await oreOf(p.userId)).toBe(MINE_GRAINS_MAX - mineBarPrice(0, 3));
		expect(await creditsOf(p.userId)).toBe(3 * BAR);
		const lines = await ledger(p.userId, "mine.smelt");
		expect(lines).toHaveLength(1);
		const row = await MineSmeltModel.findOne({ userId: p.userId }).lean();
		expect(String(lines[0]?.ref?.id)).toBe(String(row?._id));
	});

	test("several requests at the same moment pay once", async () => {
		const p = await player();
		await richMine(p.userId);
		const results = await Promise.allSettled(
			[1, 2, 3, 4].map(() => smeltOre(p.id, { bars: 2, from: 0 }, { now: T0 }))
		);
		expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
		expect(await creditsOf(p.userId)).toBe(2 * BAR);
		expect(await ledger(p.userId, "mine.smelt")).toHaveLength(1);
		expect(await MineSmeltModel.countDocuments({ userId: p.userId })).toBe(1);
		expect(await oreOf(p.userId)).toBe(MINE_GRAINS_MAX - mineBarPrice(0, 2));
	});

	test("needs the ore", async () => {
		const p = await player();
		await richMine(p.userId, { grains: mineBarPrice(0) - 1 });
		await expect(
			smeltOre(p.id, { bars: 1, from: 0 }, { now: T0 })
		).rejects.toMatchObject({ code: "NOT_ENOUGH_ORE" });
		expect(await creditsOf(p.userId)).toBe(0);
	});

	test("the furnace stops for the day and is cheap again the next", async () => {
		const p = await player();
		await richMine(p.userId);
		const all = await smeltOre(
			p.id,
			{ bars: MINE_RULES.barsPerDay, from: 0 },
			{ now: T0 }
		);
		expect(all.creditsCents).toBe(MINE_RULES.barsPerDay * BAR);
		await expect(
			smeltOre(p.id, { bars: 1, from: MINE_RULES.barsPerDay }, { now: T0 })
		).rejects.toMatchObject({ code: "MINE_DAY_FULL" });
		const next = await smeltOre(
			p.id,
			{ bars: 1, from: 0 },
			{ now: at(DAY_MS) }
		);
		expect(next.grains).toBe(mineBarPrice(0));
	});
});

describe("the weekly cap", () => {
	test("near it only the bars it still pays for are smelted", async () => {
		const p = await player();
		await richMine(p.userId);
		await paidBefore(p.userId, CAP - BAR - 1);
		const last = await smeltOre(p.id, { bars: 10, from: 0 }, { now: T0 });
		expect(last).toMatchObject({
			bars: 2,
			creditsCents: BAR + 1,
			grains: mineBarPrice(0, 2),
		});
		const ore = await oreOf(p.userId);
		await expect(
			smeltOre(p.id, { bars: 1, from: 2 }, { now: T0 })
		).rejects.toMatchObject({ code: "ARCADE_WEEK_FULL" });
		expect(await oreOf(p.userId)).toBe(ore);
		// Monday 7 Dec 2026, 00:00 UTC: a new week.
		const monday = await smeltOre(
			p.id,
			{ bars: 1, from: 0 },
			{ now: new Date("2026-12-07T00:00:00Z") }
		);
		expect(monday.creditsCents).toBe(BAR);
	});

	test("farm and mine at the same moment never pay past it", async () => {
		const left = 40;
		const players = await Promise.all([player(), player(), player()]);
		for (const p of players) {
			// biome-ignore lint/performance/noAwaitInLoops: test setup, one player at a time
			await richMine(p.userId);
			await paidBefore(p.userId, CAP - left);
			await ripe(p.userId, "squash");
		}
		await Promise.allSettled(
			players.flatMap((p) => [
				harvestFarm(p.id, opts(T0)),
				smeltOre(p.id, { bars: 2, from: 0 }, { now: T0 }),
			])
		);
		for (const p of players) {
			// biome-ignore lint/performance/noAwaitInLoops: checks per player, in order
			const week = await FarmWeekModel.findOne({ userId: p.userId }).lean();
			expect(week?.paidCents).toBe(CAP);
			expect(await creditsOf(p.userId)).toBe(left);
		}
	});
});
