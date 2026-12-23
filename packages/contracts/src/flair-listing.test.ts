import { describe, expect, test } from "bun:test";

import { birthdayHatId } from "./flair-birthday";
import { FLAIR, findFlairItem, SEASON_FLAIR } from "./flair-catalog";
import { CHRISTMAS_2026 } from "./flair-item";
import {
	type FlairListingContext,
	flairListedFor,
	listFlair,
	publicListing,
} from "./flair-listing";

const SANTA = "hat-santa-2026";
const DURING = Date.UTC(2026, 11, 7, 12);
const NOBODY: ReadonlySet<string> = new Set();
/** The last moment before the season and the first one after it. */
const CLOSED = [CHRISTMAS_2026.from - 1, CHRISTMAS_2026.until];
/** The first, a middle and the last moment of the season. */
const OPEN = [CHRISTMAS_2026.from, DURING, CHRISTMAS_2026.until - 1];

const at = (
	now: number,
	owned: ReadonlySet<string> = NOBODY
): FlairListingContext => ({ now, owned });

const ids = (c: FlairListingContext) => listFlair(FLAIR, c).map((i) => i.id);

describe("season items are listed only while they can be earned", () => {
	test("the catalogue has the season item this rule is about", () => {
		expect(findFlairItem(SANTA)?.season).toBeDefined();
		expect(SEASON_FLAIR.map((i) => i.id)).toContain(SANTA);
	});

	test("before and after the season: not listed", () => {
		for (const now of CLOSED) {
			expect(ids(at(now))).not.toContain(SANTA);
			expect(ids(publicListing(now))).not.toContain(SANTA);
		}
	});

	test("from the first to the last moment of the season: listed", () => {
		for (const now of OPEN) {
			expect(ids(at(now))).toContain(SANTA);
			expect(ids(publicListing(now))).toContain(SANTA);
		}
	});

	test("owned: listed whether the season runs or not", () => {
		for (const now of [...CLOSED, ...OPEN]) {
			expect(ids(at(now, new Set([SANTA])))).toContain(SANTA);
		}
	});

	test("every item that is not a season item is untouched by the season", () => {
		expect(ids(at(DURING)).filter((id) => id !== SANTA)).toEqual(
			FLAIR.filter(
				(i) =>
					i.season === undefined &&
					i.event === undefined &&
					(i.birthday ?? 0) <= 2026
			).map((i) => i.id)
		);
	});

	test("the birthday rule still holds: next year's hat stays hidden", () => {
		const next = findFlairItem(birthdayHatId(2027));
		expect(next).toBeDefined();
		if (next) {
			expect(flairListedFor(next, at(DURING))).toBe(false);
			expect(flairListedFor(next, at(DURING, new Set([next.id])))).toBe(true);
		}
	});
});
