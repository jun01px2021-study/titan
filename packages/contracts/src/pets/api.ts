// Requests and answers of /api/pets/* (#1608): hatching, feeding and naming a
// pet, a player's own pets and the public view of one. The server documents
// its routes with the schemas in ./api-schemas, which are checked against
// these types. Hidden genes are never sent: no field here holds one.
//
// Pure types and data, no zod: web and native import this file.
import type { ItemDef } from "../inventory";
import type { PetFoodKey, PetHunger } from "./care";
import type { PetMood, PetPerk, PetRarity } from "./genes";

/** Most pets one page of `GET /api/pets` lists. */
export const PETS_PER_PAGE = 100;

/** A perk in tenths of a percent: 45 is 4.5 %. */
export interface PetPerkView {
	key: PetPerk;
	tenths: number;
}

/** What everyone may see of a pet. */
export interface PetView {
	/** ISO time it hatched. */
	born: string;
	/** Tint "RRGGBB"; "" for none. */
	colour: string;
	/** Particle system on it; "" for none. */
	effect: string;
	/** The food its species likes best. */
	favouriteFood: PetFoodKey;
	/** 1 for a pet nobody bred. */
	generation: number;
	/** The copy (inventory id). */
	id: string;
	item: ItemDef;
	/** 1 to 10. */
	level: number;
	mood: PetMood;
	/** The name its owner gave it; "" for none. */
	name: string;
	/** XP the next level starts at; null at the top. */
	nextLevelXp: number | null;
	/** Item serials of its parents; empty for a pet nobody bred. */
	parents: number[];
	/** Its perks when it is fed. */
	perks: PetPerkView[];
	rarity: PetRarity;
	/** The copy's serial number; null when it has none. */
	serial: number | null;
	/** Percent of the species' normal size. */
	size: number;
	/** Skin number of the model. */
	skin: number;
	/** Its number in pets.cfg. */
	species: number;
	speciesName: string;
	/** One point is one minute it was worn in play. */
	xp: number;
}

/** A pet as its owner sees it. */
export interface OwnPet extends PetView {
	/** Worn in the active loadout preset. */
	equipped: boolean;
	/** The heart on the item, not a food. */
	favourite: boolean;
	/** How full it is, 0 to 100. */
	food: number;
	hunger: PetHunger;
	/** Its perks now, with hunger applied; empty when it is starving. */
	perksNow: PetPerkView[];
}

/** One kind of food a player has. */
export interface PetFoodStock {
	count: number;
	/** How much it fills, before the bonus of a favourite. */
	fill: number;
	item: ItemDef;
	key: PetFoodKey;
	name: string;
}

/** One kind of egg a player has. */
export interface PetEggStock {
	count: number;
	/** The copy to hatch next: `eggId` of `POST /api/pets/hatch`. */
	id: string;
	item: ItemDef;
}

/** `GET /api/pets?page=1`. Wrapped presents are left out everywhere. */
export interface PetsResponse {
	eggs: PetEggStock[];
	foods: PetFoodStock[];
	page: number;
	pages: number;
	/** The highest level first; the worn pet is among them. */
	pets: OwnPet[];
	total: number;
	/** The pet worn in the active preset, on every page. */
	worn: OwnPet | null;
}

/** Body of `POST /api/pets/hatch`. */
export interface HatchPetRequest {
	/** Inventory id of the egg. */
	eggId: string;
}

export interface HatchPetResponse {
	/** The egg that was used up. */
	eggId: string;
	pet: OwnPet;
}

/** Body of `POST /api/pets/:id/feed`. */
export interface FeedPetRequest {
	food: PetFoodKey;
}

export interface FeedPetResponse {
	/** The food was the favourite of its species. */
	favourite: boolean;
	/** How many of this food are left. */
	left: number;
	/** The pet after the meal. */
	pet: OwnPet;
}

/** Body of `PUT /api/pets/:id/name`; "" takes the name off. */
export interface RenamePetRequest {
	name: string;
}

export interface RenamePetResponse {
	pet: OwnPet;
}

/** `GET /api/pets/:id`: one pet, for everyone. */
export interface PublicPetResponse {
	owner: { avatar: string; name: string; steamId: string };
	pet: PetView;
}

/** `GET /api/pets/odds`: what an egg can give. Every chance is in percent. */
export interface PetOddsResponse {
	/** Pets with a tint; each tint is as likely as the others. */
	colourPct: number;
	/** The perks a pet can have; each is as likely as the others. */
	perks: PetPerk[];
	/** Rarest last. */
	rarities: {
		chancePct: number;
		/** Pets of this rarity with an effect. */
		effectPct: number;
		rarity: PetRarity;
		/** Pets of this rarity with a second perk. */
		secondPerkPct: number;
	}[];
	/** Pets with another skin than the normal one, of species that have more. */
	skinPct: number;
	/** Every species is as likely as the others. */
	species: { chancePct: number; id: number; name: string }[];
}
