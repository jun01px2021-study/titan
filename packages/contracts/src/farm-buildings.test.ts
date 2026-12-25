// Titan Farm buildings: one catalogue entry an id, rising prices, and percents
// that add up to idle pay twice as fast with all of them.
import { describe, expect, test } from "bun:test";

import {
	buildingBoost,
	FARM_BUILDING_IDS,
	FARM_BUILDINGS,
	farmBuilding,
	ownedBuildings,
} from "./farm-buildings";

describe("farm buildings", () => {
	test("one entry an id, in order, each dearer than the last", () => {
		expect(FARM_BUILDINGS.map((b) => b.id)).toEqual([...FARM_BUILDING_IDS]);
		const prices = FARM_BUILDINGS.map((b) => b.priceCents);
		expect(prices).toEqual([...new Set(prices)].sort((a, b) => a - b));
	});

	test("each one adds something", () => {
		for (const { boost } of FARM_BUILDINGS) {
			expect(boost.cents + boost.xp).toBeGreaterThan(0);
		}
	});

	test("the percents add up, and all of them double both kinds of pay", () => {
		expect(buildingBoost()).toEqual({ cents: 0, xp: 0 });
		expect(buildingBoost(["silo", "sprinklers"])).toEqual({
			cents: 25,
			xp: 75,
		});
		expect(buildingBoost(FARM_BUILDING_IDS)).toEqual({ cents: 100, xp: 100 });
	});

	test("a building counts once, and an unknown one not at all", () => {
		expect(ownedBuildings(["silo", "moat", "silo", "greenhouse"])).toEqual([
			"greenhouse",
			"silo",
		]);
		expect(buildingBoost(["silo", "silo", "moat"])).toEqual(
			farmBuilding("silo").boost
		);
	});
});
