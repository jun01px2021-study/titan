// Putting a title on a pet, moving it and taking it off (#1949). The website
// and the game both come here. A pet wears one title: one of its owner's pet
// titles, which stays in the inventory, or one it earned. A title that is put
// on leaves the pet it was on.
import type { OwnPet, SetPetTitleRequest } from "@hype/contracts/pets/api";
import {
	earnedPetTitles,
	type PetEarnedTitleKey,
} from "@hype/contracts/pets/earned-titles";
import { isPetTitleItemType } from "@hype/contracts/pets/title-item";
import { InventoryItemModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { InventoryError, itemNotFound } from "../errors";
import { changePet, putPetTitleOn } from "../item-gateway-pet";
import { type ClientSession, type Id, loadOwned, type Owner } from "../items";
import { assertNotWrapped } from "../wrapped";
import { ownPet } from "./list";
import { PET_ROW_FIELDS, type PetRow } from "./views";
import { livePets } from "./worn";

/** Refuse a title this pet has not earned. */
function assertEarned(row: PetRow, key: PetEarnedTitleKey): void {
	if (!earnedPetTitles(row.pet).includes(key)) {
		throw new InventoryError(
			409,
			"TITLE_NOT_EARNED",
			"Your pet has not earned this title yet."
		);
	}
}

/** The pet title `id` of `owner`, or the refusal the player reads. */
async function titleOf(owner: Owner, id: Id, session: ClientSession) {
	const { item, row } = await loadOwned(owner, id, session);
	if (!isPetTitleItemType(item.type)) {
		throw new InventoryError(
			400,
			"NOT_A_PET_TITLE",
			"Only a pet title can go on a pet."
		);
	}
	assertNotWrapped(row, "put on a pet");
	return row;
}

/** Give a pet a title, or take the one it has off with neither. */
export function setPetTitle(
	owner: Owner,
	petId: Id,
	{ earned, id }: SetPetTitleRequest,
	session?: ClientSession
): Promise<OwnPet> {
	return withTransaction(
		async (tx) => {
			const { userId } = owner;
			const row = await InventoryItemModel.findOne(
				livePets({ _id: petId, userId }),
				PET_ROW_FIELDS,
				{ session: tx }
			).lean<PetRow>();
			if (!row) {
				throw itemNotFound();
			}
			if (earned) {
				assertEarned(row, earned);
			}
			const title = id ? await titleOf(owner, id, tx) : null;
			await putPetTitleOn(row._id, userId, title?._id ?? null, tx);
			// Always written, so two changes of one pet can't both go through.
			await changePet(row._id, userId, { title: earned }, tx);
			const pet = await ownPet(userId, row._id, tx);
			if (!pet) {
				throw itemNotFound();
			}
			return pet;
		},
		{ session }
	);
}
