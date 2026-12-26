// The game contract does not import @hype/contracts, so its lists for pets
// (#1608) are written twice. Pure: no database.
import { expect, test } from "bun:test";
import { PET_FOOD_KEYS, PET_HUNGER } from "@hype/contracts/pets/care";
import { PET_EARNED_TITLE_KEYS } from "@hype/contracts/pets/earned-titles";
import { PET_GENDERS } from "@hype/contracts/pets/gender";
import { PET_MOODS, PET_PERKS, PET_RARITIES } from "@hype/contracts/pets/genes";
import { PET_LEVEL_MAX, PET_PERK_CAP } from "@hype/contracts/pets/perks";
import {
	PET_EARNED_TITLE_ITEM_KEYS,
	PET_FOOD_ITEM_KEYS,
	PET_GENDER_KEYS,
	PET_HUNGER_KEYS,
	PET_MOOD_KEYS,
	PET_RARITY_KEYS,
	PetPerksSchema,
	PetSlotSchema,
} from "@hype/game-contract";

test("the game knows the same moods, genders, hunger, rarities, foods, titles and perks", () => {
	expect([...PET_MOOD_KEYS]).toEqual([...PET_MOODS]);
	expect([...PET_GENDER_KEYS]).toEqual([...PET_GENDERS]);
	expect([...PET_HUNGER_KEYS]).toEqual([...PET_HUNGER]);
	expect([...PET_RARITY_KEYS]).toEqual([...PET_RARITIES]);
	expect([...PET_FOOD_ITEM_KEYS]).toEqual([...PET_FOOD_KEYS]);
	expect([...PET_EARNED_TITLE_ITEM_KEYS]).toEqual([...PET_EARNED_TITLE_KEYS]);
	expect(Object.keys(PetPerksSchema.shape).sort()).toEqual(
		[...PET_PERKS].sort()
	);
});

test("the highest level and the cap of a perk are the same", () => {
	const { level, perks } = PetSlotSchema.shape;
	expect(level.safeParse(PET_LEVEL_MAX).success).toBe(true);
	expect(level.safeParse(PET_LEVEL_MAX + 1).success).toBe(false);
	expect(perks.safeParse({ xp: PET_PERK_CAP }).success).toBe(true);
	expect(perks.safeParse({ xp: PET_PERK_CAP + 1 }).success).toBe(false);
});
