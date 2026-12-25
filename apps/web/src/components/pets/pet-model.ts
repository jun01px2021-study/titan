// The 3D model of a pet (#2037), for the item viewer. Only the species whose
// model the site has a file of; a species that is not here keeps its picture.
// The popover is on every page, so this is a short list and nothing in 3D.
import type { PetCopyView } from "@hype/contracts/pets/copy-view";

export interface PetModelRow {
	/** The path of the model, without its ending. */
	model: string;
	/** `modelscale` in pets.cfg: how big a pet of normal size is. */
	scale: number;
	/** How many of the model's skins the file has; one when left out. */
	skins?: number;
	/** What stands it on its feet, in quarter turns; 1 when left out. */
	upright?: number;
}

/** By the number of the species in pets.cfg (pet-model.test.ts compares them). */
export const PET_MODELS: Readonly<Record<number, PetModelRow>> = {
	42: { model: "player/items/all_class/pet_balloonicorn", scale: 2 },
	43: { model: "player/items/all_class/pet_reinballoonicorn", scale: 3 },
	44: {
		model:
			"workshop/player/items/all_class/hwn2020_balloonicorpse/hwn2020_balloonicorpse_scout",
		scale: 3,
	},
	69: { model: "buildables/sentry1", scale: 0.6 },
	70: { model: "buildables/sentry2", scale: 0.6, skins: 2, upright: -1 },
	71: { model: "buildables/sentry3", scale: 0.6, skins: 2, upright: -1 },
	74: {
		model: "workshop/player/items/all_class/dec18_harry/dec18_harry_medic",
		scale: 3,
	},
	75: {
		model:
			"workshop/player/items/all_class/dec18_harry_sleeping/dec18_harry_sleeping_medic",
		scale: 3,
	},
	76: {
		model:
			"workshop/player/items/all_class/dec18_harry_villainous/dec18_harry_villainous_medic",
		scale: 3,
	},
	78: { model: "props_trainyard/cart_bomb_separate", scale: 0.7, upright: 0 },
	80: { model: "harvest/pumpkin/pumpkin_small", scale: 1, upright: 0 },
	82: { model: "props_gameplay/cap_point_base", scale: 0.4, upright: 0 },
	83: {
		model:
			"workshop/player/items/all_class/dec17_sledders_sidekick/dec17_sledders_sidekick_pyro",
		scale: 3,
	},
	84: { model: "workshop/player/items/spy/spycrab/spycrab", scale: 3 },
	96: { model: "bots/demo/bot_sentry_buster", scale: 0.8, upright: 0 },
	156: { model: "player/items/all_class/pet_robro", scale: 1 },
	160: { model: "player/items/sniper/sniper_owl", scale: 1.8 },
	161: {
		model:
			"workshop/player/items/all_class/dec19_pebbles_the_penguin/dec19_pebbles_the_penguin_scout",
		scale: 2,
	},
};

/**
 * The model of a pet; null for a species without a file, and for a pet in a
 * skin that the file does not have: it would show the wrong pet.
 */
export function petModelOf(
	pet: Pick<PetCopyView, "skin" | "species"> | null | undefined
): PetModelRow | null {
	const row = pet ? PET_MODELS[pet.species] : undefined;
	return pet && row && pet.skin < (row.skins ?? 1) ? row : null;
}

/** The effects a common pet can have (PET_EFFECTS), by TF2's effect id. */
export const PET_EFFECT_IDS: Readonly<Record<string, number>> = {
	unusual_aurora_parent: 369,
	unusual_autumnbreeze_parent: 418,
	unusual_butterfly_parent_purple: 415,
	unusual_calmsnowfall_parent: 396,
	unusual_icrown_parent_purple: 367,
	unusual_pigeons_white_parent: 359,
	unusual_sizzling_parent: 364,
	unusual_spaceorbit_parent: 412,
};
