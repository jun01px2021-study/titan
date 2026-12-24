import { describe, expect, test } from "bun:test";

import { PET_RARITIES, type PetGenes } from "./genes";
import {
	capPetPerks,
	PET_LEVEL_MAX,
	PET_LEVEL_XP,
	PET_PERK_CAP,
	PET_PERK_TOTAL,
	petLevel,
	petNextLevelXp,
	petPerks,
} from "./perks";

/** A pet with the perk genes `perk1` and `perk2` (0 = none) and a strength. */
const pet = (strength: number, perk1: number, perk2 = 0): PetGenes => ({
	perk1: { hidden: [0, 0], shown: perk1 },
	perk2: { hidden: [0, 0], shown: perk2 },
	strength: { hidden: [0, 0], shown: strength },
});

describe("levels", () => {
	test("1 to 10, each one further than the last", () => {
		expect(PET_LEVEL_MAX).toBe(10);
		expect(PET_LEVEL_XP.map(petLevel)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
		expect(petLevel(59.9)).toBe(1);
		expect(petLevel(-5)).toBe(1);
		expect(petLevel(1_000_000)).toBe(10);
	});

	test("what the next level needs", () => {
		expect(petNextLevelXp(0)).toBe(60);
		expect(petNextLevelXp(60)).toBe(180);
		expect(petNextLevelXp(3000)).toBeNull();
	});
});

describe("perks", () => {
	test("a level 10 pet: 2 % for the most common, 10 % for the rarest", () => {
		expect(petPerks(pet(0, 1), 10, "fed")).toEqual({ xp: 20 });
		expect(petPerks(pet(5, 1), 10, "fed")).toEqual({ xp: 100 });
	});

	test("two perks share it", () => {
		expect(petPerks(pet(5, 1, 2), 10, "fed")).toEqual({ credits: 40, xp: 60 });
	});

	test("half while hungry, none while starving", () => {
		expect(petPerks(pet(4, 3), 10, "fed")).toEqual({ contracts: 80 });
		expect(petPerks(pet(4, 3), 10, "hungry")).toEqual({ contracts: 40 });
		expect(petPerks(pet(4, 3), 10, "starving")).toEqual({});
	});

	test("a pet without perk genes gives nothing", () => {
		expect(petPerks({}, 10, "fed")).toEqual({});
	});

	test("more with every level, and never past the cap", () => {
		expect(petPerks(pet(5, 1), 1, "fed")).toEqual({ xp: 55 });
		for (const strength of PET_RARITIES.keys()) {
			let before = 0;
			for (let level = 1; level <= PET_LEVEL_MAX; level += 1) {
				const { xp = 0 } = petPerks(pet(strength, 1), level, "fed");
				expect(xp).toBeGreaterThan(before);
				expect(xp).toBeLessThanOrEqual(PET_PERK_CAP);
				before = xp;
			}
		}
		expect(petPerks(pet(5, 1), 99, "fed")).toEqual({ xp: 100 });
	});

	test("every rarity gives more than the one before it, inside the cap", () => {
		const totals = PET_RARITIES.map((rarity) => PET_PERK_TOTAL[rarity]);
		expect(totals).toEqual([...totals].sort((a, b) => a - b));
		expect(Math.max(...totals)).toBe(PET_PERK_CAP);
	});

	test("the cap is one for all perks together", () => {
		expect(capPetPerks({ credits: 100, xp: 100 })).toEqual({
			credits: 50,
			xp: 50,
		});
		expect(capPetPerks({ credits: 40, xp: 60 })).toEqual({
			credits: 40,
			xp: 60,
		});
	});
});
