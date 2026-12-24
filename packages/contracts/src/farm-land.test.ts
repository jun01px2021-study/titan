// Titan Farm land: every plot costs more than the last, soil only ever saves
// water, and the beds end where the prices do.
import { describe, expect, test } from "bun:test";

import { FARM_CROPS, FARM_RULES } from "./farm-catalog";
import {
	FARM_LAND_PRICES,
	FARM_MAX_BEDS,
	FARM_SOILS,
	farmBeds,
	farmSoil,
	nextLand,
	nextSoil,
	waterInSoil,
} from "./farm-land";

describe("land", () => {
	test("each plot costs more than the one before it", () => {
		FARM_LAND_PRICES.forEach((price, i) => {
			expect(price).toBeGreaterThan(FARM_LAND_PRICES[i - 1] ?? 0);
		});
	});

	test("a farm grows bed by bed up to the last plot for sale", () => {
		expect(farmBeds(undefined)).toBe(FARM_RULES.cropBeds);
		expect(nextLand(farmBeds(0))).toEqual({ bed: 6, priceCents: 5000 });
		expect(nextLand(farmBeds(4))).toEqual({ bed: 10, priceCents: 80_000 });
		expect(farmBeds(5)).toBe(FARM_MAX_BEDS);
		expect(nextLand(FARM_MAX_BEDS)).toBeNull();
		expect(farmBeds(99)).toBe(FARM_MAX_BEDS);
	});
});

describe("soil", () => {
	test("each tier costs more and saves more water", () => {
		for (let tier = 1; tier < FARM_SOILS.length; tier += 1) {
			const soil = farmSoil(tier);
			const before = farmSoil(tier - 1);
			expect(soil.priceCents).toBeGreaterThan(before.priceCents);
			expect(soil.lessWater).toBeGreaterThan(before.lessWater);
			for (const crop of FARM_CROPS) {
				const need = waterInSoil(crop.water, tier);
				expect(need).toBeLessThan(waterInSoil(crop.water, tier - 1));
				expect(need).toBeGreaterThan(0);
			}
		}
	});

	test("plain dirt changes nothing, the best has no next", () => {
		expect(waterInSoil(60, undefined)).toBe(60);
		expect(waterInSoil(60, 1)).toBe(54);
		expect(waterInSoil(720, 3)).toBe(504);
		expect(nextSoil(0)?.tier).toBe(1);
		expect(nextSoil(FARM_SOILS.length - 1)).toBeNull();
		expect(farmSoil(99)).toBe(farmSoil(FARM_SOILS.length - 1));
	});
});
