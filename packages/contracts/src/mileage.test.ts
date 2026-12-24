import { describe, expect, test } from "bun:test";

import { findFlairItem } from "./flair-catalog";
import {
	anniversaryOpenOn,
	anniversaryPoints,
	countsForMileage,
	MILEAGE,
	MILEAGE_REWARD_IDS,
	MILEAGE_REWARDS,
	mileageDue,
	mileageSeconds,
	nextAnniversary,
} from "./mileage";

const QUARTER = MILEAGE.dayMinutes * 60;
const played = (day: string, seconds = QUARTER) => ({
	day,
	red: seconds,
	total: seconds,
});
const JOINED = new Date("2020-03-10T18:00:00Z");

describe("a day played", () => {
	test("counts from the minutes in the table on, on either team", () => {
		expect(countsForMileage(played("2027-01-02", QUARTER - 1))).toBe(false);
		expect(countsForMileage(played("2027-01-02"))).toBe(true);
		expect(
			countsForMileage({ blu: QUARTER / 2, red: QUARTER / 2, total: QUARTER })
		).toBe(true);
	});

	test("being away or watching earns nothing", () => {
		const hour = 3600;
		expect(mileageSeconds({ afk: hour, red: hour, total: hour })).toBe(0);
		expect(mileageSeconds({ red: 0, total: hour })).toBe(0);
		expect(
			mileageSeconds({ afk: hour, red: hour + QUARTER, total: hour + QUARTER })
		).toBe(QUARTER);
		expect(mileageSeconds({})).toBe(0);
	});

	test("pays once per day, however often it is listed, and not before the start", () => {
		const due = mileageDue(
			[
				played("2027-01-03", 9 * 3600),
				played("2027-01-02"),
				played("2027-01-02"),
				played("2026-12-25"),
				played("2027-01-04", 60),
			],
			null
		);
		expect(due.map((d) => [d.key, d.points])).toEqual([
			["day:2027-01-02", MILEAGE.dayPoints],
			["day:2027-01-03", MILEAGE.dayPoints],
		]);
	});
});

describe("an anniversary", () => {
	test("is open for its days only, and never before the first year", () => {
		expect(anniversaryOpenOn(JOINED, "2027-03-09")).toBeNull();
		expect(anniversaryOpenOn(JOINED, "2027-03-10")).toEqual({
			day: "2027-03-10",
			years: 7,
		});
		expect(anniversaryOpenOn(JOINED, "2027-04-08")?.years).toBe(7);
		expect(anniversaryOpenOn(JOINED, "2027-04-09")).toBeNull();
		const fresh = new Date("2027-03-10T00:00:00Z");
		expect(anniversaryOpenOn(fresh, "2027-03-11")).toBeNull();
	});

	test("one before the start day never pays", () => {
		const joined = new Date("2020-12-25T00:00:00Z");
		expect(anniversaryOpenOn(joined, "2027-01-05")).toBeNull();
		expect(nextAnniversary(joined, "2027-01-05").day).toBe("2027-12-25");
	});

	test("reaches over the end of the year", () => {
		const joined = new Date("2020-12-20T00:00:00Z");
		expect(anniversaryOpenOn(joined, "2028-01-10")).toEqual({
			day: "2027-12-20",
			years: 7,
		});
	});

	test("29 February falls on the 28th in other years", () => {
		const joined = new Date("2024-02-29T12:00:00Z");
		expect(nextAnniversary(joined, "2027-01-05").day).toBe("2027-02-28");
		expect(nextAnniversary(joined, "2027-03-01").day).toBe("2028-02-29");
	});

	test("pays once a year, and only with a day played", () => {
		const days = [played("2027-03-12"), played("2027-03-20")];
		expect(mileageDue(days, JOINED).map((d) => d.key)).toEqual([
			"day:2027-03-12",
			"anniversary:2027",
			"day:2027-03-20",
		]);
		expect(mileageDue([played("2027-03-12", 60)], JOINED)).toEqual([]);
		expect(mileageDue(days, null)).toHaveLength(2);
	});

	test("pays more each year, up to the cap", () => {
		expect(anniversaryPoints(1)).toBe(100);
		expect(anniversaryPoints(7)).toBe(700);
		expect(anniversaryPoints(25)).toBe(1000);
	});
});

describe("the rewards", () => {
	test("each is a look of the Shop, once, with a cost", () => {
		expect(MILEAGE_REWARDS.map((r) => r.itemId)).toEqual([
			...MILEAGE_REWARD_IDS,
		]);
		expect(new Set(MILEAGE_REWARD_IDS).size).toBe(MILEAGE_REWARD_IDS.length);
		for (const { cost, itemId } of MILEAGE_REWARDS) {
			expect(findFlairItem(itemId)?.source.kind).toBe("shop");
			expect(cost).toBeGreaterThan(0);
		}
	});
});
