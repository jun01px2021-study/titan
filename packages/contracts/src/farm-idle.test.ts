// Titan Farm idle pay: bigger crops earn more, boosts count once and only
// while their crop is ripe, and a store never holds more than one day's pay.
import { describe, expect, test } from "bun:test";

import { FARM_CROPS, FARM_RULES, farmCrop } from "./farm-catalog";
import {
	FARM_IDLE_CROPS,
	FARM_IDLE_DAY,
	type IdleCrop,
	idlePerHour,
	idleStore,
	wholePay,
} from "./farm-idle";

const HOUR = 3_600_000;
const NONE = { cents: 0, xp: 0 };
const after = (crops: readonly IdleCrop[], hours: number, kept = NONE) =>
	wholePay(idleStore(kept, crops, hours * HOUR));

describe("idle pay", () => {
	test("a bigger crop earns more an hour", () => {
		FARM_CROPS.forEach((crop, i) => {
			const last = FARM_CROPS[i - 1];
			const before = last ? FARM_IDLE_CROPS[last.id] : NONE;
			expect(FARM_IDLE_CROPS[crop.id].cents).toBeGreaterThan(before.cents);
			expect(FARM_IDLE_CROPS[crop.id].xp).toBeGreaterThan(before.xp);
		});
	});

	test("a crop earns by the hour from when it was ripe", () => {
		expect(after([{ id: "corn", since: 0 }], 2)).toEqual({ cents: 26, xp: 8 });
		expect(after([{ id: "corn", since: HOUR }], 2)).toEqual({
			cents: 13,
			xp: 4,
		});
		expect(after([{ id: "corn", since: 3 * HOUR }], 2)).toEqual(NONE);
	});

	test("a pumpkin adds a tenth of the credits, a cabbage a tenth of the XP", () => {
		expect(idlePerHour(["pumpkin", "pumpkin"])).toEqual({
			cents: 55,
			xp: 16,
		});
		expect(idlePerHour(["cabbage", "pumpkin"]).xp).toBe(11);
		expect(idlePerHour([])).toEqual(NONE);
	});

	test("a boost only counts from when its crop was ripe", () => {
		const crops: IdleCrop[] = [
			{ id: "wheat", since: 0 },
			{ id: "pumpkin", since: 5 * HOUR },
		];
		// 180 of wheat, 125 of pumpkin, and a tenth of what both earned in the
		// last five hours (21.5).
		expect(after(crops, 10).cents).toBe(326);
	});

	test("buildings add their percent on top of the crops' own boosts", () => {
		const both = { cents: 50, xp: 100 };
		expect(idlePerHour(["corn"], both)).toEqual({ cents: 19.5, xp: 8 });
		expect(idlePerHour(["pumpkin", "pumpkin"], both)).toEqual({
			cents: 82.5,
			xp: 32,
		});
		const crops: IdleCrop[] = [{ id: "corn", since: 0 }];
		expect(wholePay(idleStore(NONE, crops, 2 * HOUR, both))).toEqual({
			cents: 39,
			xp: 16,
		});
	});

	test("buildings add nothing to pay kept from before, nor to the day's limit", () => {
		const both = { cents: 100, xp: 100 };
		const kept = { cents: 40, xp: 10 };
		expect(idleStore(kept, [], HOUR, both)).toEqual(kept);
		expect(
			idleStore(kept, [{ id: "pumpkin", since: 0 }], 1000 * HOUR, both)
		).toEqual({ ...FARM_IDLE_DAY });
	});

	test("two steps give the same as one", () => {
		const crops: IdleCrop[] = [{ id: "squash", since: 0 }];
		const half = idleStore(NONE, crops, 0.5 * HOUR);
		const late = idleStore(
			half,
			[{ id: "squash", since: 0.5 * HOUR }],
			1.75 * HOUR
		);
		expect(wholePay(late)).toEqual(after(crops, 1.75));
	});

	test("a store holds one day's pay and no more", () => {
		const crops: IdleCrop[] = [{ id: "pumpkin", since: 0 }];
		expect(after(crops, 1000)).toEqual({ ...FARM_IDLE_DAY });
	});

	test("a week of it stays far under the weekly credit limit", () => {
		expect(7 * FARM_IDLE_DAY.cents).toBeLessThan(FARM_RULES.weeklyCapCents / 4);
		expect(FARM_IDLE_DAY.cents).toBeLessThan(farmCrop("cabbage").creditsCents);
	});
});
