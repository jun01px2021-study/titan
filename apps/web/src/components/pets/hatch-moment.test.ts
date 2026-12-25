/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import { PET_RARITIES } from "@hype/contracts/pets/genes";
import { PET_SIZE_LIMITS } from "@hype/contracts/pets/species";

import {
	articleOf,
	HATCH_EGG_MS,
	HATCH_KNOCKS_MS,
	hatchMoment,
	PET_SIZE_BIGGEST,
} from "./hatch-moment";

describe("the moment a pet hatches (#1997)", () => {
	test("a rarer pet gets a bigger one", () => {
		const moments = PET_RARITIES.map((rarity) => hatchMoment(rarity, false));
		for (const [index, moment] of moments.entries()) {
			const before = moments[index - 1];
			expect(moment.step).toBe(index);
			if (before) {
				expect(moment.confetti).toBeGreaterThan(before.confetti);
				expect(moment.holdMs).toBeGreaterThan(before.holdMs);
			}
		}
		expect(hatchMoment("Common", false).rays).toBe(false);
		expect(hatchMoment("Mythic", false).rays).toBe(true);
		// An Unusual pet of any rarity gets the biggest one.
		expect(hatchMoment("Common", true)).toEqual(hatchMoment("Mythic", false));
	});

	test("the egg is knocked before it bursts", () => {
		expect(Math.max(...HATCH_KNOCKS_MS)).toBeLessThan(HATCH_EGG_MS);
	});

	test("the biggest pet fills its picture", () => {
		expect(PET_SIZE_BIGGEST).toBe(PET_SIZE_LIMITS.max);
	});

	test("a or an", () => {
		expect(PET_RARITIES.map(articleOf)).toEqual([
			"a",
			"an",
			"a",
			"an",
			"a",
			"a",
		]);
	});
});
