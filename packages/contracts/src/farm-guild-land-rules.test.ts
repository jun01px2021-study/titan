import { describe, expect, test } from "bun:test";

import { FARM_CROPS, FARM_RULES } from "./farm-catalog";
import {
	bestOwnCentsPerDrip,
	canPayGuildUpkeep,
	GUILD_CROP_IDS,
	GUILD_CROPS,
	GUILD_LAND,
	GUILD_UPKEEP_MS,
	guildCropPay,
	isGuildCropId,
	isGuildPlotNumber,
} from "./farm-guild-land-rules";

const NOW = Date.UTC(2026, 11, 25);

describe("guild crops", () => {
	test("stand in order of size, far bigger than a crop of one player", () => {
		const waters = GUILD_CROPS.map((crop) => crop.water);
		expect(waters).toEqual([...waters].sort((a, b) => a - b));
		const biggest = Math.max(...FARM_CROPS.map((crop) => crop.water));
		expect(Math.min(...waters)).toBeGreaterThan(biggest);
	});

	test("pay a drip at most a sixth more than a player's own best crop", () => {
		for (const crop of GUILD_CROPS) {
			const perDrip = crop.centsPer100Drips / 100;
			expect(perDrip).toBeGreaterThanOrEqual(bestOwnCentsPerDrip());
			expect(perDrip).toBeLessThanOrEqual((bestOwnCentsPerDrip() * 7) / 6);
		}
	});

	test("a share never adds up to more than the crop, however it is split", () => {
		for (const id of GUILD_CROP_IDS) {
			const whole = guildCropPay(id, 1000);
			const parts = [1, 333, 666].map((drips) => guildCropPay(id, drips));
			const sum = (key: "cents" | "xp") =>
				parts.reduce((total, part) => total + part[key], 0);
			expect(sum("cents")).toBeLessThanOrEqual(whole.cents);
			expect(sum("xp")).toBe(whole.xp);
		}
	});

	test("only the big crops grow on guild land", () => {
		expect(isGuildCropId("pumpkin")).toBe(true);
		expect(isGuildCropId("squash")).toBe(false);
	});
});

describe("guild plots", () => {
	test("have the numbers from 1 to the last one", () => {
		expect(
			[0, 1, 1.5, GUILD_LAND.plots, GUILD_LAND.plots + 1].map(isGuildPlotNumber)
		).toEqual([false, true, false, true, false]);
	});

	test("upkeep is paid ahead up to the limit and never after the time is up", () => {
		const ahead = (weeks: number) => NOW + weeks * GUILD_UPKEEP_MS;
		expect(canPayGuildUpkeep(ahead(1), NOW)).toBe(true);
		expect(canPayGuildUpkeep(ahead(GUILD_LAND.maxWeeksAhead - 1), NOW)).toBe(
			true
		);
		expect(canPayGuildUpkeep(ahead(GUILD_LAND.maxWeeksAhead), NOW)).toBe(false);
		expect(canPayGuildUpkeep(NOW, NOW)).toBe(false);
	});

	test("a week of upkeep costs less than one player may earn in it", () => {
		expect(GUILD_LAND.upkeepCents).toBeLessThan(FARM_RULES.weeklyCapCents);
	});
});
