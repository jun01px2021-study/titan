// Farm land and soil: rising prices, one plot and one tier at a time, paid
// once however often it is pressed, and what better soil does to a crop.
import { describe, expect, test } from "bun:test";
import { FARM_RULES } from "@hype/contracts/farm-catalog";
import {
	FARM_LAND_PRICES,
	FARM_MAX_BEDS,
	farmSoil,
} from "@hype/contracts/farm-land";

import { race, setupTestDb } from "../commerce/test-helpers";
import {
	buyFarmLand,
	buyFarmSoil,
	getFarm,
	harvestFarm,
	plantFarm,
	waterFarm,
} from "./farm";
import {
	creditsOf,
	ledger,
	opts,
	player,
	plotOf,
	stock,
	T0,
} from "./test-helpers";

setupTestDb("farm-land");

const FIRST = FARM_RULES.cropBeds + 1;
const ALL_LAND = FARM_LAND_PRICES.reduce((sum, price) => sum + price, 0);

describe("land", () => {
	test("each plot costs its price and adds a bed, until there are no more", async () => {
		const p = await player(ALL_LAND);
		for (const [i, price] of FARM_LAND_PRICES.entries()) {
			// biome-ignore lint/performance/noAwaitInLoops: plots are bought one after the other
			const result = await buyFarmLand(p.id, FIRST + i, opts(T0));
			expect(result.costCents).toBe(price);
			expect(result.state.beds).toBe(FIRST + i);
		}
		expect(await creditsOf(p.userId)).toBe(0);
		expect((await getFarm(p.id, opts(T0))).land).toBeNull();
		await expect(
			buyFarmLand(p.id, FARM_MAX_BEDS, opts(T0))
		).rejects.toMatchObject({ code: "LAND_NOT_FOR_SALE", status: 409 });
		expect(await ledger(p.userId, "farm.land_buy")).toHaveLength(
			FARM_LAND_PRICES.length
		);
	});

	test("the same plot pressed twice at once is paid once", async () => {
		const p = await player(ALL_LAND);
		await stock(p.userId, {});
		const { failed, ok } = await race(2, () =>
			buyFarmLand(p.id, FIRST, opts(T0))
		);
		expect(ok).toHaveLength(1);
		expect(failed).toHaveLength(1);
		expect(await creditsOf(p.userId)).toBe(ALL_LAND - FARM_LAND_PRICES[0]);
		expect((await getFarm(p.id, opts(T0))).beds).toBe(FIRST);
	});

	test("no plot out of order and none without the credits", async () => {
		const p = await player(FARM_LAND_PRICES[0] - 1);
		await expect(buyFarmLand(p.id, FIRST + 1, opts(T0))).rejects.toMatchObject({
			code: "LAND_NOT_FOR_SALE",
		});
		await expect(buyFarmLand(p.id, FIRST, opts(T0))).rejects.toMatchObject({
			code: "INSUFFICIENT_FUNDS",
		});
		expect(await plotOf(p.userId)).toBeNull();
	});

	test("the new bed grows a crop of its own", async () => {
		const p = await player(ALL_LAND);
		await stock(p.userId, { seeds: { squash: 2 } });
		await expect(
			plantFarm(p.id, "squash", { ...opts(T0), bed: FIRST })
		).rejects.toMatchObject({ code: "NO_BED" });
		await buyFarmLand(p.id, FIRST, opts(T0));
		const { state } = await plantFarm(p.id, "squash", {
			...opts(T0),
			bed: FIRST,
		});
		expect(state.crops.map((c) => c.bed)).toEqual([FIRST]);
	});
});

describe("soil", () => {
	test("goes up one step at a time in one bed", async () => {
		const p = await player(100_000);
		await expect(buyFarmSoil(p.id, 2, 2, opts(T0))).rejects.toMatchObject({
			code: "SOIL_NOT_FOR_SALE",
		});
		await expect(buyFarmSoil(p.id, FIRST, 1, opts(T0))).rejects.toMatchObject({
			code: "NO_BED",
		});
		await buyFarmSoil(p.id, 2, 1, opts(T0));
		const { state } = await buyFarmSoil(p.id, 2, 2, opts(T0));
		expect(state.soils).toEqual([0, 2, 0, 0, 0]);
		expect(await creditsOf(p.userId)).toBe(
			100_000 - farmSoil(1).priceCents - farmSoil(2).priceCents
		);
	});

	test("the same step pressed twice at once is paid once", async () => {
		const p = await player(100_000);
		await stock(p.userId, {});
		const { failed, ok } = await race(2, () =>
			buyFarmSoil(p.id, 1, 1, opts(T0))
		);
		expect(ok).toHaveLength(1);
		expect(failed).toHaveLength(1);
		expect(await creditsOf(p.userId)).toBe(100_000 - farmSoil(1).priceCents);
	});

	test("a crop in better soil is ready with less water, and pays the same", async () => {
		const p = await player(farmSoil(1).priceCents);
		await stock(p.userId, { drips: 100, seeds: { squash: 1 } });
		await buyFarmSoil(p.id, 1, 1, opts(T0));
		await plantFarm(p.id, "squash", { ...opts(T0), bed: 1 });
		const { poured, state } = await waterFarm(p.id, "all", opts(T0));
		expect(poured).toBe(54);
		expect(state.crop).toMatchObject({ need: 0, stage: 3, waterNeeded: 54 });
		const { harvest } = await harvestFarm(p.id, opts(T0));
		expect(harvest.creditsCents).toBe(300);
	});

	test("under a crop that has nearly enough water it makes it ripe", async () => {
		const p = await player(farmSoil(1).priceCents);
		await stock(p.userId, { crop: { cropId: "squash", water: 58 } });
		const { state } = await buyFarmSoil(p.id, 1, 1, opts(T0));
		expect(state.crop).toMatchObject({ need: 0, water: 54, waterNeeded: 54 });
		expect(state.canHarvest).toBe(true);
	});
});
