import { describe, expect, test } from "bun:test";

import { DEFENCE, DEFENCE_LIMITS } from "./farm-defence-rules";
import { GUILD_LAND } from "./farm-guild-land-rules";
import {
	RAID,
	RAID_ROWS,
	raidDamage,
	raidGoal,
	raidRowOf,
	raidSeed,
} from "./farm-raid-rules";

describe("rows of guild land", () => {
	test("every plot stands in one row of neighbours", () => {
		const rows = Array.from({ length: GUILD_LAND.plots }, (_, i) =>
			raidRowOf(i + 1)
		);
		for (let row = 1; row <= RAID_ROWS; row += 1) {
			expect(rows.filter((r) => r === row)).toHaveLength(RAID.plotsPerRow);
		}
		expect(rows).toEqual([...rows].sort((a, b) => a - b));
	});

	test("each row has its own waves every day", () => {
		const seeds = [
			raidSeed(1, 1),
			raidSeed(1, 2),
			raidSeed(2, 1),
			raidSeed(2, 2),
		];
		expect(new Set(seeds).size).toBe(seeds.length);
		expect(raidSeed(1, 1)).toBe(raidSeed(1, 1));
	});
});

describe("a raid", () => {
	test("can be held by one good player for one guild", () => {
		expect(raidGoal(1)).toBeLessThanOrEqual(DEFENCE.maxWaves);
		expect(raidGoal(3)).toBe(3 * RAID.goalPerGuild);
		expect(RAID.minWaves).toBeLessThan(RAID.goalPerGuild);
	});

	test("stays open for a fight that began on its day", () => {
		const longestMs = (DEFENCE_LIMITS.maxTicks / DEFENCE.ticksPerSecond) * 1000;
		expect(RAID.graceMs).toBeGreaterThan(longestMs);
	});

	test("takes whole drips and never the whole crop", () => {
		expect(raidDamage(0)).toBe(0);
		expect(raidDamage(4)).toBe(0);
		expect(raidDamage(1499)).toBe(299);
	});
});
