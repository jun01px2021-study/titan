// Idle pay against a real replica set: earned from the server's clock, kept
// when a crop is harvested, collected once, and never past the day's or the
// week's limit.
import { describe, expect, test } from "bun:test";
import { FARM_RULES, farmWeek } from "@hype/contracts/farm-catalog";
import { FARM_IDLE_DAY } from "@hype/contracts/farm-idle";
import { FarmPlotModel, FarmWeekModel } from "@hype/db";

import { race, setupTestDb } from "../commerce/test-helpers";
import {
	buyFarmSoil,
	collectFarmIdle,
	getFarm,
	harvestFarm,
	waterFarm,
} from "./farm";
import {
	at,
	creditsOf,
	DAY_MS,
	ledger,
	opts,
	player,
	plotOf,
	ripe,
	stock,
	T0,
} from "./test-helpers";

setupTestDb("farm-idle");

const HOUR = 3_600_000;

describe("earning", () => {
	test("starts when the crop has all its water, not before", async () => {
		const p = await player();
		await stock(p.userId, { crop: { cropId: "corn", water: 299 }, drips: 1 });
		expect((await getFarm(p.id, opts(at(HOUR)))).idle).toMatchObject({
			perHour: { cents: 0, xp: 0 },
			waiting: { cents: 0, xp: 0 },
		});
		await waterFarm(p.id, 1, opts(at(HOUR)));
		expect((await getFarm(p.id, opts(at(3 * HOUR)))).idle).toMatchObject({
			collect: { cents: 26, xp: 8 },
			perHour: { cents: 13, xp: 4 },
			waiting: { cents: 26, xp: 8 },
		});
	});

	test("better soil that makes a crop ripe starts it too", async () => {
		const p = await player(100_000);
		await stock(p.userId, { crop: { cropId: "corn", water: 280 } });
		await buyFarmSoil(p.id, 1, 1, opts(at(5 * HOUR)));
		const { idle } = await getFarm(p.id, opts(at(6 * HOUR)));
		expect(idle.waiting).toEqual({ cents: 13, xp: 4 });
	});

	test("what a crop earned is kept when it is harvested", async () => {
		const p = await player();
		await ripe(p.userId, "corn");
		const { state } = await harvestFarm(p.id, opts(at(2 * HOUR)));
		expect(state.idle.waiting).toEqual({ cents: 26, xp: 8 });
		const later = await getFarm(p.id, opts(at(9 * HOUR)));
		expect(later.idle.waiting).toEqual({ cents: 26, xp: 8 });
	});
});

describe("collecting", () => {
	test("pays the credits and XP that wait, and starts again from there", async () => {
		const p = await player();
		await ripe(p.userId, "corn");
		const paid = await collectFarmIdle(p.id, opts(at(2 * HOUR)));
		expect(paid).toMatchObject({ creditsCents: 26, xp: 8 });
		expect(paid.state.idle).toMatchObject({
			today: { cents: 26, xp: 8 },
			waiting: { cents: 0, xp: 0 },
		});
		expect(await creditsOf(p.userId)).toBe(26);
		await expect(
			collectFarmIdle(p.id, opts(at(2 * HOUR)))
		).rejects.toMatchObject({ code: "NOTHING_TO_COLLECT", status: 409 });
		const next = await getFarm(p.id, opts(at(3 * HOUR)));
		expect(next.idle.waiting).toEqual({ cents: 13, xp: 4 });
	});

	test("pressed four times at once it pays once", async () => {
		const p = await player();
		await ripe(p.userId, "pumpkin");
		const { failed, ok } = await race(4, () =>
			collectFarmIdle(p.id, opts(at(2 * HOUR)))
		);
		expect(ok).toHaveLength(1);
		expect(failed).toHaveLength(3);
		expect(await creditsOf(p.userId)).toBe(55);
		expect(await ledger(p.userId, "farm.idle")).toHaveLength(1);
	});

	test("the day's limit holds and the next day pays again", async () => {
		const p = await player();
		await ripe(p.userId, "pumpkin");
		// T0 is 10:00 UTC on 2 Dec: both of these are on 5 Dec.
		const day = 2.6 * DAY_MS;
		const full = await collectFarmIdle(p.id, opts(at(day)));
		expect(full.creditsCents).toBe(FARM_IDLE_DAY.cents);
		const { idle } = await getFarm(p.id, opts(at(day + 8 * HOUR)));
		expect(idle.waiting.cents).toBeGreaterThan(0);
		expect(idle.collect).toEqual({ cents: 0, xp: 0 });
		await expect(
			collectFarmIdle(p.id, opts(at(day + 8 * HOUR)))
		).rejects.toMatchObject({ code: "NOTHING_TO_COLLECT" });
		const next = await collectFarmIdle(p.id, opts(at(day + DAY_MS)));
		expect(next.creditsCents).toBe(FARM_IDLE_DAY.cents);
	});

	test("credits past the weekly limit go on waiting, the XP is paid", async () => {
		const p = await player();
		await ripe(p.userId, "corn");
		await FarmWeekModel.create({
			paidCents: FARM_RULES.weeklyCapCents - 10,
			userId: p.userId,
			week: farmWeek(T0),
		});
		const paid = await collectFarmIdle(p.id, opts(at(2 * HOUR)));
		expect(paid).toMatchObject({ creditsCents: 10, xp: 8 });
		expect(paid.state.idle.waiting).toEqual({ cents: 16, xp: 0 });
	});

	test("a farm with nothing ripe has nothing to collect and is not written", async () => {
		const p = await player();
		await stock(p.userId, { crop: { cropId: "corn", water: 10 } });
		const before = await plotOf(p.userId);
		await expect(collectFarmIdle(p.id, opts(at(DAY_MS)))).rejects.toMatchObject(
			{ code: "NOTHING_TO_COLLECT" }
		);
		expect((await plotOf(p.userId))?.v).toBe(before?.v ?? -1);
		expect(await FarmPlotModel.countDocuments({ userId: p.userId })).toBe(1);
	});
});
