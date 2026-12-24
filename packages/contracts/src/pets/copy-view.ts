// What every place that shows a pet copy says of it (#1608): the tile, the
// hover card, a trade, a listing, a stake. It is one of the fields of
// ItemCopyView (../item-copy). Hidden genes are not in it, for its owner
// neither: nothing on the site could prove them to a buyer, so a claim about
// them would only be good for a scam.
//
// Pure data and functions, no zod: web and native import this file.
import type { PetCopy } from "../pets";
import { type PetHunger, petHunger } from "./care";
import {
	type PetMood,
	type PetPerk,
	type PetRarity,
	petColour,
	petEffect,
	petMood,
	petRarity,
	petSize,
	petSkin,
} from "./genes";
import { petLevel, petPerks } from "./perks";
import { petSpecies } from "./species";

/** A perk in tenths of a percent: 45 is 4.5 %. */
export interface PetPerkAmount {
	key: PetPerk;
	tenths: number;
}

export interface PetCopyView {
	/** Tint "RRGGBB"; "" for none. */
	colour: string;
	/** Particle system on it; "" for none. */
	effect: string;
	/** 1 for a pet nobody bred. */
	generation: number;
	hunger: PetHunger;
	level: number;
	mood: PetMood;
	/** The name its owner gave it; "" for none. */
	name: string;
	/** Item serials of its parents; empty for a pet nobody bred. */
	parents: number[];
	/** Its perks at this level when it is fed. */
	perks: PetPerkAmount[];
	rarity: PetRarity;
	/** Percent of the species' normal size. */
	size: number;
	/** Skin number of the model. */
	skin: number;
	/** Its number in pets.cfg. */
	species: number;
	speciesName: string;
}

/** What shows of a stored pet; null for none and for a species that is no more. */
export function petCopyView(
	pet: PetCopy | null | undefined
): PetCopyView | null {
	const species = pet ? petSpecies(pet.species) : null;
	if (!(pet && species)) {
		return null;
	}
	const { genes } = pet;
	const level = petLevel(pet.xp ?? 0);
	const perks = Object.entries(petPerks(genes, level, "fed")) as [
		PetPerk,
		number,
	][];
	return {
		colour: petColour(genes, species),
		effect: petEffect(genes),
		generation: pet.generation ?? 1,
		hunger: petHunger(pet.food),
		level,
		mood: petMood(genes),
		name: pet.name ?? "",
		parents: [...(pet.parents ?? [])],
		perks: perks.map(([key, tenths]) => ({ key, tenths })),
		rarity: petRarity(genes),
		size: petSize(genes, species),
		skin: petSkin(genes, species),
		species: species.id,
		speciesName: species.name,
	};
}
