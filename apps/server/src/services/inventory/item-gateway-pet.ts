// The item gateway for the pet on a copy (#1608). It changes only the food, the
// name, the worn earned title, the XP and the litters of a pet, and which pet a pet title is
// on (`onPet`, #1949), in place (same `_id`, same
// owner, same serial) and in the caller's transaction. Meals and names are
// decided by ./pets/care.ts, titles by ./pets/titles.ts, litters by
// ./pets/breeding.ts, play time by
// ../game/economy/pet-playtime.ts.
import type { PetEarnedTitleKey } from "@hype/contracts/pets/earned-titles";
import { InventoryItemModel, type mongoose } from "@hype/db";

type ObjectId = mongoose.Types.ObjectId;
type ClientSession = mongoose.ClientSession;
type Id = string | ObjectId;

export interface PetChange {
	/** What it has in its stomach now. */
	food?: number;
	name?: string;
	/** The earned title it wears now (#1949); null takes it off. */
	title?: PetEarnedTitleKey | null;
	/** XP to add. */
	xp?: number;
}

/** Change the pet on a copy, only while `userId` still holds it. */
export async function changePet(
	rowId: ObjectId,
	userId: Id,
	{ food, name, title, xp }: PetChange,
	session: ClientSession
): Promise<void> {
	await InventoryItemModel.updateOne(
		{ _id: rowId, userId },
		{
			$set: {
				...(food === undefined ? {} : { "pet.food": food }),
				...(name === undefined ? {} : { "pet.name": name }),
				...(title ? { "pet.title": title } : {}),
			},
			...(title === null ? { $unset: { "pet.title": 1 } } : {}),
			...(xp === undefined ? {} : { $inc: { "pet.xp": xp } }),
		},
		{ session }
	);
}

/**
 * One more litter for a pet of `userId` that had `litters` until now. False when
 * it had another one meanwhile or is no longer theirs: nothing changed then.
 */
export async function addPetLitter(
	rowId: ObjectId,
	userId: Id,
	{ litters, restsUntil }: { litters: number; restsUntil: Date | null },
	session: ClientSession
): Promise<boolean> {
	const { modifiedCount } = await InventoryItemModel.updateOne(
		{
			_id: rowId,
			"pet.litters": litters > 0 ? litters : { $in: [null, 0] },
			userId,
		},
		{
			$set: {
				"pet.litters": litters + 1,
				...(restsUntil ? { "pet.restsUntil": restsUntil } : {}),
			},
			...(restsUntil ? {} : { $unset: { "pet.restsUntil": 1 } }),
		},
		{ session }
	);
	return modifiedCount === 1;
}

/** Take these pet titles of `userId` off their pets. Returns how many were on one. */
export async function takePetTitlesOff(
	titleIds: readonly ObjectId[],
	userId: Id,
	session?: ClientSession
): Promise<number> {
	const { modifiedCount } = await InventoryItemModel.updateMany(
		{ _id: { $in: titleIds }, userId },
		{ $unset: { onPet: 1 } },
		{ session }
	);
	return modifiedCount;
}

/**
 * Put the pet title `titleId` of `userId` on their pet, or leave the pet with
 * none (null). First off, then on: the unique index allows one title on a pet.
 */
export async function putPetTitleOn(
	petId: ObjectId,
	userId: Id,
	titleId: ObjectId | null,
	session: ClientSession
): Promise<void> {
	await InventoryItemModel.updateMany(
		// `$type` as in the partial index, so the query can use it.
		{ onPet: { $eq: petId, $type: "objectId" }, userId },
		{ $unset: { onPet: 1 } },
		{ session }
	);
	if (titleId) {
		await InventoryItemModel.updateOne(
			{ _id: titleId, userId },
			{ $set: { onPet: petId } },
			{ session }
		);
	}
}
