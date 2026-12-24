// Which pet a player wears (#1608): the exact copy in the Pet slot of the
// preset they play with. Every read, meal and reward asks here, so they can't
// disagree about which one is worn.
import { PET_SLOT_ID } from "@hype/contracts/pets";
import { PET_SPECIES } from "@hype/contracts/pets/species";
import { LoadoutSlotModel, type mongoose, ProfileModel } from "@hype/db";

import type { ClientSession, Id } from "../items";
import { activeLoadoutPreset } from "../name-tags";
import { NOT_WRAPPED } from "../wrapped";

/** Copies that are pets and can be shown and cared for, narrowed by `only`. */
export const livePets = (
	only: Record<string, unknown>
): Record<string, unknown> => ({
	pet: { $ne: null },
	"pet.species": { $in: [...PET_SPECIES.keys()] },
	...NOT_WRAPPED,
	...only,
});

/** The copy picked in the Pet slot of `preset`, or null. */
export async function pickedPet(
	userId: Id,
	preset: number,
	session?: ClientSession
): Promise<mongoose.Types.ObjectId | null> {
	const row = await LoadoutSlotModel.findOne(
		{ preset, slot: PET_SLOT_ID, userId },
		{ inventoryId: 1 },
		{ session }
	).lean();
	return row?.inventoryId ?? null;
}

/** The copy picked in the Pet slot of the active preset, or null. */
export async function activePet(
	userId: Id,
	session?: ClientSession
): Promise<mongoose.Types.ObjectId | null> {
	const profile = await ProfileModel.findOne(
		{ userId },
		{ "gameSettings.loadoutPreset": 1 },
		{ session }
	).lean();
	return await pickedPet(
		userId,
		activeLoadoutPreset(profile?.gameSettings),
		session
	);
}
