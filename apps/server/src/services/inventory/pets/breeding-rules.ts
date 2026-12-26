// Which two pets of a player can breed (#2017), from the rules in
// @hype/contracts/pets/breeding, and what the player reads when they can't.
import {
	type PetNoPair,
	type PetNotReady,
	type PetParent,
	petNoPair,
} from "@hype/contracts/pets/breeding";
import { petGender } from "@hype/contracts/pets/gender";
import { InventoryItemModel } from "@hype/db";

import { InventoryError, itemNotFound } from "../errors";
import type { ClientSession, Id } from "../items";
import { isNumbered, type NumberedPet } from "./bred-pets";
import { PET_ROW_FIELDS, type PetRow } from "./views";
import { livePets } from "./worn";

/** What the player reads when two pets can't have young now. */
const REFUSALS: Readonly<Record<PetNoPair | PetNotReady, string>> = {
	BABY: "One of these pets is still a baby.",
	LITTER_LIMIT: "One of these pets had all the litters it can have.",
	NOT_FED: "Both pets must be fed before they can breed.",
	RELATED: "These pets are family, so they can't have young.",
	RESTING: "One of these pets still rests from its last litter.",
	SAME_GENDER: "A litter needs one female and one male.",
	SAME_PET: "Choose two pets.",
};

export const breedingRefused = (reason: PetNoPair | PetNotReady) =>
	new InventoryError(409, reason, REFUSALS[reason]);

/** A pet as the rules read it. */
export const petParentOf = ({ pet, serial }: NumberedPet): PetParent => ({
	food: pet.food,
	gender: petGender(pet),
	grownAt: pet.grownAt,
	litters: pet.litters ?? 0,
	parents: pet.parents ?? [],
	restsUntil: pet.restsUntil,
	serial,
});

/**
 * Two pets of `userId`, in the order of `petIds`. Refuses two that can never
 * have young.
 */
export async function petPair(
	userId: Id,
	petIds: readonly string[],
	session?: ClientSession
): Promise<[NumberedPet, NumberedPet]> {
	const rows = await InventoryItemModel.find(
		livePets({ _id: { $in: petIds }, userId }),
		PET_ROW_FIELDS,
		{ session }
	).lean<PetRow[]>();
	const [a, b] = petIds.map((id) =>
		rows.filter(isNumbered).find((row) => String(row._id) === id.toLowerCase())
	);
	if (!(a && b)) {
		throw itemNotFound();
	}
	const never = petNoPair(petParentOf(a), petParentOf(b));
	if (never) {
		throw breedingRefused(never);
	}
	return [a, b];
}
