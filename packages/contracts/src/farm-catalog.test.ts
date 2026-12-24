// Titan Farm pure rules: drip math, stages, UTC days and weeks, and the
// economy bound (the farm never pays more than the weekly cap, however much
// water a player has, and alts gain nothing net).
import { describe, expect, test } from "bun:test";

import {
	addBonusDrips,
	type DripClock,
	dripsAt,
	FARM_CROP_IDS,
	FARM_CROPS,
	FARM_RULES,
	farmCrop,
	farmDay,
	farmMaxOwnDripsPerWeek,
	farmProgress,
	farmStage,
	farmWeek,
	farmWeeklyPay,
	farmWeekResetsAt,
	fullInSeconds,
	nextDripInSeconds,
	spendDrips,
	waterToPour,
} from "./farm-catalog";

const MIN = 60_000;
const HALF = 30_000;
const T0 = Date.UTC(2026, 11, 2, 10, 0, 0);
const clock = (drips: number, at = T0): DripClock => ({ at, drips });

describe("drips", () => {
	test("two drips a minute", () => {
		expect(dripsAt(clock(0), T0 + HALF - 1).drips).toBe(0);
		expect(dripsAt(clock(0), T0 + HALF).drips).toBe(1);
		expect(dripsAt(clock(0), T0 + MIN).drips).toBe(2);
		expect(dripsAt(clock(10), T0 + 5 * MIN).drips).toBe(20);
		expect(nextDripInSeconds(clock(0), T0 + 10_000)).toBe(20);
	});

	test("partial progress toward the next drip is kept", () => {
		const after = dripsAt(clock(0), T0 + MIN + 10_000);
		expect(after).toEqual({ at: T0 + MIN, drips: 2 });
		const spent = spendDrips(after, 1, T0 + MIN + 10_000);
		expect(dripsAt(spent, T0 + MIN + HALF).drips).toBe(2);
	});

	test("regen stops at 100, even after a long time offline", () => {
		expect(dripsAt(clock(0), T0 + 199 * MIN).drips).toBe(100);
		expect(dripsAt(clock(0), T0 + 365 * 24 * 60 * MIN).drips).toBe(100);
		expect(dripsAt(clock(99), T0 + 30 * 24 * 60 * MIN).drips).toBe(100);
		expect(nextDripInSeconds(clock(100), T0)).toBeNull();
		expect(fullInSeconds(clock(100), T0)).toBe(0);
	});

	test("an empty tank is full after 50 minutes, not before", () => {
		expect(fullInSeconds(clock(0), T0)).toBe(50 * 60);
		expect(dripsAt(clock(0), T0 + 50 * MIN - 1).drips).toBe(99);
		expect(dripsAt(clock(0), T0 + 50 * MIN).drips).toBe(100);
	});

	test("a tank saved full under the old cap of 50 fills on to 100", () => {
		expect(dripsAt(clock(50), T0 + 25 * MIN).drips).toBe(100);
		expect(dripsAt(clock(50), T0 + 60 * MIN).drips).toBe(100);
		// Bonus drips saved above 50 are kept as well.
		expect(dripsAt(clock(130), T0 + 60 * MIN).drips).toBe(130);
	});

	test("time to full counts every missing drip", () => {
		expect(fullInSeconds(clock(98), T0 + 10_000)).toBe(20 + 30);
	});

	test("bonus drips go above 100 up to 150; regen never adds above 100", () => {
		const bonus = addBonusDrips(clock(95), 20, T0);
		expect(bonus.drips).toBe(115);
		expect(dripsAt(bonus, T0 + 1000 * MIN).drips).toBe(115);
		expect(addBonusDrips(clock(140), 20, T0).drips).toBe(150);
		expect(addBonusDrips(clock(150), 2, T0).drips).toBe(150);
		// Spending back below the cap starts a fresh wait from the spend.
		const spent = spendDrips(dripsAt(bonus, T0 + 60 * MIN), 30, T0 + 60 * MIN);
		expect(spent.drips).toBe(85);
		expect(dripsAt(spent, T0 + 60 * MIN + HALF - 1).drips).toBe(85);
		expect(dripsAt(spent, T0 + 60 * MIN + HALF).drips).toBe(86);
	});

	test("a clock in the future never adds drips", () => {
		expect(dripsAt(clock(5, T0 + 60 * MIN), T0).drips).toBe(5);
	});
});

describe("stages", () => {
	test("Seedling 0%, Tree 30%, Fruit 70%, Harvest 100%", () => {
		const need = farmCrop("corn").water;
		expect(farmStage(0, need)).toBe(0);
		expect(farmStage(Math.ceil(need * 0.3) - 1, need)).toBe(0);
		expect(farmStage(Math.ceil(need * 0.3), need)).toBe(1);
		expect(farmStage(Math.ceil(need * 0.7) - 1, need)).toBe(1);
		expect(farmStage(Math.ceil(need * 0.7), need)).toBe(2);
		expect(farmStage(need - 1, need)).toBe(2);
		expect(farmStage(need, need)).toBe(3);
		expect(farmProgress(need / 2, need)).toBe(0.5);
	});

	test("watering pours the choice, never past the drips or the crop's need", () => {
		expect(waterToPour(1, 5, 100)).toBe(1);
		expect(waterToPour(10, 5, 100)).toBe(5);
		expect(waterToPour(10, 50, 3)).toBe(3);
		expect(waterToPour("all", 50, 30)).toBe(30);
		expect(waterToPour("all", 20, 30)).toBe(20);
		expect(waterToPour("all", 0, 30)).toBe(0);
	});
});

describe("days and weeks (UTC)", () => {
	test("weeks start on Monday 00:00 UTC", () => {
		// 2 Dec 2026 is a Wednesday.
		expect(farmWeek(new Date(T0))).toBe("2026-11-30");
		expect(farmWeek(new Date("2026-11-30T00:00:00Z"))).toBe("2026-11-30");
		expect(farmWeek(new Date("2026-11-29T23:59:59Z"))).toBe("2026-11-23");
		expect(farmWeekResetsAt(new Date(T0)).toISOString()).toBe(
			"2026-12-07T00:00:00.000Z"
		);
		expect(farmDay(new Date("2026-12-02T23:59:59Z"))).toBe("2026-12-02");
	});
});

describe("economy: the farm is never a credit printer", () => {
	test("the six crops, in data, with prices below their yield", () => {
		expect(FARM_CROPS.map((c) => c.id)).toEqual([...FARM_CROP_IDS]);
		expect(FARM_CROP_IDS).toEqual([
			"squash",
			"cabbage",
			"peppers",
			"corn",
			"wheat",
			"pumpkin",
		]);
		for (const c of FARM_CROPS) {
			expect(c.priceCents).toBeGreaterThan(0);
			expect(c.priceCents).toBeLessThan(c.creditsCents);
		}
	});

	test("an EXP pack is a rare harvest drop, a cosmetic the usual one", () => {
		expect(FARM_RULES.expPackPercent).toBe(10);
		for (const c of FARM_CROPS) {
			// Under half a percent of harvests, whatever the crop.
			const pack = (c.itemPermille / 1000) * (FARM_RULES.expPackPercent / 100);
			expect(pack).toBeGreaterThan(0);
			expect(pack).toBeLessThan(0.005);
		}
	});

	test("a week's own water: regen plus every bonus drip", () => {
		const weekTicks = 7 * 24 * 60 * 2;
		expect(farmMaxOwnDripsPerWeek()).toBe(
			weekTicks +
				FARM_RULES.bonusCap +
				7 * FARM_RULES.checkInDrips +
				7 * FARM_RULES.friendsPerDay * FARM_RULES.friendThanksDrips
		);
	});

	test("whatever they grow, a week of water never pays past the cap", () => {
		for (const crop of FARM_CROPS) {
			let left = farmMaxOwnDripsPerWeek() + FARM_RULES.cropBeds * crop.water;
			let paid = 0;
			while (left >= crop.water) {
				paid += farmWeeklyPay(paid, crop.creditsCents);
				left -= crop.water;
			}
			expect(paid).toBeLessThanOrEqual(FARM_RULES.weeklyCapCents);
		}
	});

	test("alts gain nothing net: a ring of accounts pours no more water than its members own", () => {
		// Each account regens all week, checks in daily and waters up to 5
		// friends a day with 1 drip (the cheapest way to farm thanks).
		const accounts = 6;
		const r = FARM_RULES;
		let ownDrips = 0;
		let poured = 0;
		for (let a = 0; a < accounts; a += 1) {
			let meter = clock(r.regenCap);
			ownDrips += r.regenCap;
			for (let day = 0; day < 7; day += 1) {
				const start = T0 + day * 24 * 60 * MIN;
				meter = addBonusDrips(meter, r.checkInDrips, start);
				ownDrips += r.checkInDrips;
				for (let f = 0; f < Math.min(r.friendsPerDay, accounts - 1); f += 1) {
					meter = spendDrips(meter, 1, start);
					poured += 1;
					meter = addBonusDrips(meter, r.friendThanksDrips, start);
					ownDrips += r.friendThanksDrips;
				}
				// Spend the rest on their own crop; regen refills it all day.
				for (let m = 0; m < 24 * 60; m += 1) {
					const now = start + m * MIN;
					const held = dripsAt(meter, now).drips;
					poured += held;
					meter = spendDrips(meter, held, now);
				}
			}
			const end = T0 + 7 * 24 * 60 * MIN;
			poured += dripsAt(meter, end).drips;
		}
		// Every drip poured anywhere came from one of the accounts' own sources.
		const regenPerAccount = 7 * 24 * 60 * 2;
		expect(poured).toBeLessThanOrEqual(ownDrips + accounts * regenPerAccount);
		// And no account's own sources ever beat the weekly drip bound.
		expect(ownDrips / accounts + regenPerAccount).toBeLessThanOrEqual(
			farmMaxOwnDripsPerWeek()
		);
	});
});
