// Game contract — items domain: pets as items (#1608). The worn pet is the
// `pet` object on the Pet slot of the `loadout` section (./items.ts); a player
// feeds and names a pet with the events `items.pet.feed` and
// `items.pet.rename`, and their pets and foods come from the read `pets` of a
// player. pets_tf2 only shows what the server sends: levels, hunger and perks
// are never counted in the game.
//
// Moods, perks and foods are pinned to @hype/contracts/pets by a server test;
// this package does not depend on contracts.
// After changing this file run `bun run game:gen-sp` and `bun run game:gen-docs`.
import { z } from "zod";

import { ObjectIdString } from "../common";
import { defineEvent } from "../registry";

export const PET_MOOD_KEYS = [
	"calm",
	"playful",
	"shy",
	"brave",
	"lazy",
	"curious",
] as const;

/** Fed: food above 50. Hungry: 1 to 50. Starving: 0. */
export const PET_HUNGER_KEYS = ["fed", "hungry", "starving"] as const;

export const PET_RARITY_KEYS = [
	"Common",
	"Uncommon",
	"Rare",
	"Epic",
	"Legendary",
	"Mythic",
] as const;

/** Foods, in alphabetical order. */
export const PET_FOOD_ITEM_KEYS = [
	"banana",
	"bread",
	"dalokohs",
	"fishcake",
	"robo_sandvich",
	"sandvich",
	"steak",
] as const;

/** A perk in tenths of a percent with hunger applied: 45 is 4.5 %. */
const PerkTenths = z.number().int().min(1).max(100).optional();

/**
 * What the worn pet gives now; a perk it does not have is left out, and all
 * together are never above 100 (10 %). Nothing counts while its owner is AFK.
 */
export const PetPerksSchema = z.object({
	/** Money picked up in Mann vs. Machine. */
	cash: PerkTenths,
	/** Progress of contracts. */
	contracts: PerkTenths,
	/** Credits earned by playing. */
	credits: PerkTenths,
	/** Chance of drops. */
	luck: PerkTenths,
	/** How often the pet brings a present. */
	present: PerkTenths,
	/** Slower wear of weapons. */
	wear: PerkTenths,
	/** XP. */
	xp: PerkTenths,
});

const PetSpeciesNumber = z.number().int().min(1);
const PetLevel = z.number().int().min(1).max(10);

/** The `pet` object of the Pet slot. */
export const PetSlotSchema = z.object({
	/** Its tint, "RRGGBB"; empty: none. */
	colour: z.string(),
	/** The copy that is worn (`inventoryId`). */
	copy: ObjectIdString,
	/** Particle system on it; empty: none. */
	effect: z.string(),
	hunger: z.enum(PET_HUNGER_KEYS),
	level: PetLevel,
	mood: z.enum(PET_MOOD_KEYS),
	/** The name its owner gave it; empty: none. */
	name: z.string(),
	perks: PetPerksSchema,
	/** Percent of the species' `modelscale`. */
	size: z.number().int().min(1).max(1000),
	/** Skin number of the model. */
	skin: z.number().int().min(0),
	/** Its number in `configs/pets.cfg`. */
	species: PetSpeciesNumber,
});
export type PetSlot = z.infer<typeof PetSlotSchema>;

/* --------------------------------- events ---------------------------------- */

export const itemsPetFeed = defineEvent({
	class: "value",
	description:
		"Feed one owned pet with one owned food, which is used up. The food fills it by its own value, half as much again when it is the favourite of the species, up to 100. A full pet is refused (`PET_FULL`) and the food is kept.",
	domain: "items",
	emitters: ["pets_tf2"],
	limits: { perPlayerPerMinute: 30 },
	payload: z
		.object({
			/** The pet (`inventoryId`). */
			copy: ObjectIdString,
			food: z.enum(PET_FOOD_ITEM_KEYS),
		})
		.strict(),
	result: z.object({
		/** The food was the favourite of the species. */
		favourite: z.boolean(),
		/** How full the pet is after the meal, 0 to 100. */
		food: z.number().int().min(0).max(100),
		hunger: z.enum(PET_HUNGER_KEYS),
		/** How many of this food the player still has. */
		left: z.number().int().min(0),
	}),
	type: "items.pet.feed",
});

export const itemsPetRename = defineEvent({
	class: "settings",
	description:
		"Name one owned pet, or take its name off with an empty one. At most 32 letters and 63 bytes; a name that does not fit is refused (`INVALID_NAME`), a word that is not allowed too (`NAME_NOT_ALLOWED`).",
	domain: "items",
	emitters: ["pets_tf2"],
	limits: { perPlayerPerMinute: 10 },
	payload: z
		.object({
			/** The pet (`inventoryId`). */
			copy: ObjectIdString,
			/** Longer than a name may be, so that a long one gets its own refusal. */
			name: z.string().max(200),
		})
		.strict(),
	result: z.object({
		/** The name as it is kept: trimmed, single spaces. */
		name: z.string(),
	}),
	type: "items.pet.rename",
});

/* ---------------------------------- read ----------------------------------- */

/** Most pets one answer lists. */
export const PETS_LIST_MAX = 100;

/** Answer of the read `pets` of a player: the pets and foods they own. */
export const PlayerPetsResponse = z.object({
	/** Foods they have at least one of; wrapped presents are left out. */
	foods: z.array(
		z.object({
			count: z.number().int().min(1),
			key: z.enum(PET_FOOD_ITEM_KEYS),
			/** The name of the food, to show. */
			name: z.string(),
		})
	),
	/** The worn pet first, then the highest level; wrapped presents are left out. */
	pets: z
		.array(
			z.object({
				/** The copy (`inventoryId`). */
				copy: ObjectIdString,
				/** Worn in the active preset. */
				equipped: z.boolean(),
				hunger: z.enum(PET_HUNGER_KEYS),
				level: PetLevel,
				/** The name its owner gave it; empty: none. */
				name: z.string(),
				rarity: z.enum(PET_RARITY_KEYS),
				/** Its number in `configs/pets.cfg`. */
				species: PetSpeciesNumber,
			})
		)
		.max(PETS_LIST_MAX),
});
export type PlayerPets = z.infer<typeof PlayerPetsResponse>;
