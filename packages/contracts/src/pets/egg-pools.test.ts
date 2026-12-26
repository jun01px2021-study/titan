/** What each pet egg can give (#2001). */
import { describe, expect, test } from "bun:test";

import {
	EGG_SPECIES_IDS,
	PET_EGG_POOLS,
	petEggPool,
	SHOP_EGG_POOL,
} from "./egg-pools";
import { PET_EGG_KEYS, petEggFunction, petEggOf } from "./eggs";
import { PET_RARITIES, PET_RARITY_ODDS, type PetRarity } from "./genes";
import { EGG_SPECIES } from "./species";

const idsOf = (key: (typeof PET_EGG_KEYS)[number]) =>
	PET_EGG_POOLS[key].species.map(({ id }) => id);

describe("egg pools", () => {
	test("every species is in exactly one list", () => {
		const listed = PET_EGG_KEYS.flatMap((key) => EGG_SPECIES_IDS[key]);
		expect(listed.toSorted((a, b) => a - b)).toEqual(
			EGG_SPECIES.map(({ id }) => id).toSorted((a, b) => a - b)
		);
	});

	test.each([...PET_EGG_KEYS])("the odds of %s add up", (key) => {
		const { odds, species } = PET_EGG_POOLS[key];
		expect(PET_RARITIES.reduce((sum, r) => sum + odds[r], 0)).toBe(1000);
		expect(odds.Mythic).toBeGreaterThan(0);
		expect(species.length).toBeGreaterThan(0);
	});

	test("a better egg gives a better pet more often", () => {
		for (const [at, rarity] of PET_RARITIES.entries()) {
			// The chance of this rarity or a better one.
			const atLeast = PET_EGG_KEYS.map((key) =>
				PET_RARITIES.slice(at).reduce(
					(sum: number, r: PetRarity) => sum + PET_EGG_POOLS[key].odds[r],
					0
				)
			);
			expect(atLeast, rarity).toEqual(atLeast.toSorted((a, b) => a - b));
		}
		const mythic = PET_EGG_KEYS.map((key) => PET_EGG_POOLS[key].odds.Mythic);
		expect(new Set(mythic).size).toBe(PET_EGG_KEYS.length);
	});

	test("a better egg has species that no plainer egg has", () => {
		for (const [at, key] of PET_EGG_KEYS.entries()) {
			const plainer = new Set(PET_EGG_KEYS.slice(0, at).flatMap(idsOf));
			expect(
				idsOf(key).some((id) => !plainer.has(id)),
				key
			).toBe(true);
		}
	});

	test("the egg of the shop keeps the odds it was sold with", () => {
		for (const fn of [undefined, null, "", "PetEgg_gold"]) {
			expect(petEggPool(fn)).toBe(SHOP_EGG_POOL);
		}
		expect(SHOP_EGG_POOL.odds).toEqual(PET_RARITY_ODDS);
		expect(SHOP_EGG_POOL.odds).toEqual({
			Common: 500,
			Epic: 60,
			Legendary: 24,
			Mythic: 6,
			Rare: 140,
			Uncommon: 270,
		});
		expect(SHOP_EGG_POOL.species).toEqual(EGG_SPECIES);
	});

	test("an egg names its pool by the function of its item", () => {
		for (const key of PET_EGG_KEYS) {
			expect(petEggOf(petEggFunction(key))).toBe(key);
			expect(petEggPool(petEggFunction(key))).toBe(PET_EGG_POOLS[key]);
		}
	});
});
