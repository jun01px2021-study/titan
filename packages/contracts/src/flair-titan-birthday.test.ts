import { describe, expect, test } from "bun:test";

import {
	findFlairItem,
	flairPriceCents,
	flairTradeable,
} from "./flair-catalog";
import { flairListedFor } from "./flair-listing";
import {
	nextTitanBirthdayYear,
	ordinal,
	TITAN_BIRTHDAY_FLAIR,
	TITAN_FOUNDED,
	TITAN_HAT_YEARS,
	titanAge,
	titanBirthdayEvent,
	titanBirthdayNow,
	titanHatFor,
	titanHatId,
} from "./flair-titan-birthday";

const YEAR_SUFFIX_RE = / \(\d+\)$/;

describe("Titan's birthday", () => {
	test("founded on 10 November 2015", () => {
		expect(new Date(TITAN_FOUNDED).toISOString()).toBe(
			"2015-11-10T00:00:00.000Z"
		);
		expect(titanAge(2027)).toBe(12);
		expect(titanBirthdayEvent(2030)).toBe("Titan Turns 15");
	});

	test("ordinals", () => {
		expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 112].map(ordinal)).toEqual(
			[
				"1st",
				"2nd",
				"3rd",
				"4th",
				"11th",
				"12th",
				"13th",
				"21st",
				"22nd",
				"23rd",
				"101st",
				"112th",
			]
		);
	});

	test("the birthday week runs 10 to 16 November, UTC", () => {
		expect(titanBirthdayNow(Date.UTC(2027, 10, 9, 23, 59))).toBeNull();
		expect(titanBirthdayNow(Date.UTC(2027, 10, 10))).toEqual({
			age: 12,
			until: Date.UTC(2027, 10, 17),
			year: 2027,
		});
		expect(titanBirthdayNow(Date.UTC(2027, 10, 16, 23, 59))?.age).toBe(12);
		expect(titanBirthdayNow(Date.UTC(2027, 10, 17))).toBeNull();
	});

	test("the next birthday is this year's until its week ends", () => {
		expect(nextTitanBirthdayYear(Date.UTC(2026, 11, 13))).toBe(2027);
		expect(nextTitanBirthdayYear(Date.UTC(2027, 10, 16, 12))).toBe(2027);
		expect(nextTitanBirthdayYear(Date.UTC(2027, 10, 17))).toBe(2028);
	});
});

describe("Titan birthday hats", () => {
	test("one hat a birthday, every year from 2027 with no gaps", () => {
		expect(TITAN_HAT_YEARS[0]).toBe(2027);
		TITAN_HAT_YEARS.forEach((year, i) => {
			expect(year).toBe(2027 + i);
		});
	});

	test("each year looks different: its own name and its own blurb", () => {
		const names = TITAN_BIRTHDAY_FLAIR.map((i) =>
			i.name.replace(YEAR_SUFFIX_RE, "")
		);
		expect(new Set(names).size).toBe(names.length);
		expect(new Set(TITAN_BIRTHDAY_FLAIR.map((i) => i.blurb)).size).toBe(
			TITAN_BIRTHDAY_FLAIR.length
		);
	});

	test("event hats: in the catalogue, named with their year, never sold or traded", () => {
		for (const year of TITAN_HAT_YEARS) {
			const item = findFlairItem(titanHatId(year));
			expect(item?.kind).toBe("hat");
			expect(item?.name).toContain(String(year));
			expect(item?.blurb).toContain(`${ordinal(titanAge(year))} birthday`);
			expect(item?.source).toEqual({
				kind: "event",
				label: titanBirthdayEvent(year),
			});
			expect(item?.event).toBe(titanBirthdayEvent(year));
			expect(item?.birthday).toBeUndefined();
			expect(item ? flairPriceCents(item) : -1).toBeNull();
			expect(item ? flairTradeable(item) : true).toBe(false);
		}
	});

	test("listed only to owners, so next year's hat stays a surprise", () => {
		const id = titanHatId(2027);
		const item = findFlairItem(id);
		expect(item).toBeDefined();
		const now = Date.UTC(2027, 10, 12);
		if (item) {
			const listedTo = (owned: string[]) =>
				flairListedFor(item, { now, owned: new Set(owned) });
			expect(listedTo([])).toBe(false);
			expect(listedTo([id])).toBe(true);
		}
	});

	test("titanHatFor picks that year's hat, or none", () => {
		expect(titanHatFor(2027)).toBe("hat-titan-2027");
		expect(titanHatFor(2030)).toBe("hat-titan-2030");
		expect(titanHatFor(2026)).toBeNull();
		expect(titanHatFor(2099)).toBeNull();
	});

	// Real clock on purpose: this goes red the day after a birthday week whose
	// next year has no hat yet. Fix it by adding that year's hat
	// (./flair-titan-birthday.ts, its drawing and colours).
	test("a hat for the next Titan birthday", () => {
		expect(titanHatFor(nextTitanBirthdayYear(Date.now()))).not.toBeNull();
	});
});
