import { describe, expect, test } from "bun:test";

import {
	SLEIGH_HAT_FIRST,
	SLEIGH_HAT_FLAIR,
	SLEIGH_HAT_YEARS,
	sleighHatFor,
} from "./flair-sleigh";
import { siteItemLegacyId } from "./site-items";
import { FIRST_SLEIGH_YEAR, sleighSeason } from "./sleigh-season";

describe("Sleigh Pilot Cap", () => {
	test("one cap a year, from the first season on", () => {
		expect(SLEIGH_HAT_FIRST).toBe(FIRST_SLEIGH_YEAR);
		expect(SLEIGH_HAT_FLAIR).toHaveLength(SLEIGH_HAT_YEARS.length);
		for (const [i, item] of SLEIGH_HAT_FLAIR.entries()) {
			const year = SLEIGH_HAT_YEARS[i] ?? 0;
			expect(item.id).toBe(sleighHatFor(year) ?? "");
			expect(item.name).toContain(String(year));
			expect(item.event).toContain(String(year));
			// The campaign contract pays it as an item of the store catalogue.
			expect(siteItemLegacyId({ id: item.id, source: "flair" })).not.toBeNull();
		}
	});

	test("no cap for a year without a season", () => {
		expect(sleighHatFor(FIRST_SLEIGH_YEAR - 1)).toBeNull();
	});

	// Two seasons ahead, so the team hears of it long before it is needed.
	test("a cap for the next seasons", () => {
		const next = sleighSeason(new Date()).year + 2;
		expect(sleighHatFor(next)).not.toBeNull();
	});
});
