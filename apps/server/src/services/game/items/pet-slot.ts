// The Pet slot of the game's loadout (#1608): the usual fields of a slot and
// `pet`, what makes this copy the pet it is, with its hunger already in the
// perks. The plugin only shows what is here.
import { PET_SLOT_ID, PET_SLOT_KEY, type PetCopy } from "@hype/contracts/pets";
import { petHunger } from "@hype/contracts/pets/care";
import {
	petColour,
	petEffect,
	petMood,
	petSize,
	petSkin,
} from "@hype/contracts/pets/genes";
import { petLevel, petPerks } from "@hype/contracts/pets/perks";
import { petSpecies } from "@hype/contracts/pets/species";
import { InventoryItemModel } from "@hype/db";
import type { LoadoutSlotView, PetSlot } from "@hype/game-contract";

import { NOT_WRAPPED } from "../../inventory/wrapped";
import type { ObjectId } from "../core/types";

interface PetRow {
	_id: ObjectId;
	pet: PetCopy;
}

/** What the game shows of a pet copy; null for a species that is no more. */
export function petSlotView({ _id, pet }: PetRow): PetSlot | null {
	const species = petSpecies(pet.species);
	if (!species) {
		return null;
	}
	const level = petLevel(pet.xp);
	const hunger = petHunger(pet.food);
	return {
		colour: petColour(pet.genes, species),
		copy: String(_id),
		effect: petEffect(pet.genes),
		hunger,
		level,
		mood: petMood(pet.genes),
		name: pet.name,
		perks: petPerks(pet.genes, level, hunger),
		size: petSize(pet.genes, species),
		skin: petSkin(pet.genes, species),
		species: species.id,
	};
}

/**
 * Put the worn pet on its slot, or take the slot out when the copy that was
 * picked is gone, wrapped or no pet: no other copy stands in for it.
 */
export async function addWornPet(
	userId: ObjectId,
	rows: readonly { inventoryId?: ObjectId | null; slot: number }[],
	bySlot: Map<string, LoadoutSlotView>
): Promise<void> {
	const view = bySlot.get(PET_SLOT_KEY);
	if (!view) {
		return;
	}
	bySlot.delete(PET_SLOT_KEY);
	const picked = rows.find((row) => row.slot === PET_SLOT_ID)?.inventoryId;
	if (!picked) {
		return;
	}
	const copy = await InventoryItemModel.findOne(
		{ _id: picked, pet: { $ne: null }, userId, ...NOT_WRAPPED },
		{ pet: 1 }
	).lean<PetRow>();
	const pet = copy && petSlotView(copy);
	if (pet) {
		bySlot.set(PET_SLOT_KEY, { ...view, pet });
	}
}
