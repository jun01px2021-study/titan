// The catalogue item (StoreItem, type "Pet") of one pet species in one rarity
// (#1608), made when the first such pet hatches. Everything else about a pet
// is on its copy (`InventoryItem.pet`).
import { PET_ITEM_TYPE } from "@hype/contracts/pets";
import type { PetRarity } from "@hype/contracts/pets/genes";
import { petPicture } from "@hype/contracts/pets/picture";
import type { PetSpecies } from "@hype/contracts/pets/species";
import { type mongoose, StoreItemModel } from "@hype/db";

import { invalidateItemCaches } from "../staff-items/audit";

/** The key of the item: "<number in pets.cfg>:<rarity>". */
export const petKey = (species: number, rarity: PetRarity): string =>
	`${species}:${rarity}`;

export interface PetDef {
	_id: mongoose.Types.ObjectId;
	name: string;
	quality: string;
}

/**
 * The item of a species and rarity, made on its first pet, in the caller's
 * transaction (an aborted one leaves no item behind). Two first pets racing on
 * the unique key conflict as transactions: the loser runs again and finds the
 * item of the winner. Price 0: the shop never sells or buys a pet.
 */
export async function ensurePetDef(
	species: PetSpecies,
	rarity: PetRarity,
	session: mongoose.ClientSession
): Promise<PetDef> {
	const key = petKey(species.id, rarity);
	const existing = await StoreItemModel.findOne(
		// `$type` as in the partial unique index, so the query can use it.
		{ petKey: { $eq: key, $type: "string" } },
		{ _id: 1, name: 1, quality: 1 },
		{ session }
	).lean<PetDef>();
	if (existing) {
		return existing;
	}
	const [doc] = await StoreItemModel.create(
		[
			{
				description: "A pet that follows you in game.",
				image: petPicture(species),
				isGiftable: true,
				isMarketable: true,
				isTradable: true,
				name: species.name,
				petKey: key,
				price: 0,
				quality: rarity,
				type: PET_ITEM_TYPE,
			},
		],
		{ session }
	);
	if (!doc) {
		throw new Error(`pet item ${key} was not created`);
	}
	invalidateItemCaches();
	return { _id: doc._id, name: doc.name, quality: doc.quality };
}
