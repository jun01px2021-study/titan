// The item gateway for the pet on a copy (#1608). It changes only the food, the
// name and the XP of a pet, in place (same `_id`, same owner, same serial) and
// in the caller's transaction. Meals and names are decided by ./pets/care.ts,
// play time by ../game/economy/pet-playtime.ts.
import { InventoryItemModel, type mongoose } from "@hype/db";

type ObjectId = mongoose.Types.ObjectId;
type ClientSession = mongoose.ClientSession;
type Id = string | ObjectId;

export interface PetChange {
	/** What it has in its stomach now. */
	food?: number;
	name?: string;
	/** XP to add. */
	xp?: number;
}

/** Change the pet on a copy, only while `userId` still holds it. */
export async function changePet(
	rowId: ObjectId,
	userId: Id,
	{ food, name, xp }: PetChange,
	session: ClientSession
): Promise<void> {
	await InventoryItemModel.updateOne(
		{ _id: rowId, userId },
		{
			$set: {
				...(food === undefined ? {} : { "pet.food": food }),
				...(name === undefined ? {} : { "pet.name": name }),
			},
			...(xp === undefined ? {} : { $inc: { "pet.xp": xp } }),
		},
		{ session }
	);
}
