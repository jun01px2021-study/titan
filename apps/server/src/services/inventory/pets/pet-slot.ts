// The slots of one exact copy: the Pet slot (#1608) and the mini hats (#1998).
// Two pets of one species and rarity share a catalogue item, and so do a hat
// with an Unusual effect and one without. These slots go by the copy its owner
// picked (`inventoryId`) and by nothing else: another copy of the same item
// never takes its place.
import { MINI_HAT_SLOT_IDS } from "@hype/contracts/mini-hats";
import { PET_SLOT_ID } from "@hype/contracts/pets";
import { InventoryItemModel, LoadoutSlotModel, type mongoose } from "@hype/db";

import { InventoryError } from "../errors";
import { type WornCandidate, wornCopyOf } from "../worn-copy";
import { NOT_WRAPPED } from "../wrapped";

const EXACT_COPY_SLOT_IDS: readonly number[] = [
	PET_SLOT_ID,
	...MINI_HAT_SLOT_IDS,
];

/** Whether this slot is of one exact copy. */
export const isExactCopySlot = (slot: number): boolean =>
	EXACT_COPY_SLOT_IDS.includes(slot);

/** The copy worn in a slot: in one of an exact copy only the very one that was picked. */
export const wornInSlot = <T extends WornCandidate & { _id: unknown }>(
	slot: number,
	copies: readonly T[],
	picked?: unknown
): T | undefined =>
	isExactCopySlot(slot)
		? copies.find((copy) => String(copy._id) === String(picked))
		: wornCopyOf(copies, picked);

/** Refuse a copy of a pet item that is no pet: a definition staff gave by hand. */
export function assertRealPet(copy: { pet?: unknown }): void {
	if (!copy.pet) {
		throw new InventoryError(400, "WRONG_SLOT", "This item is not a pet.");
	}
}

/**
 * Empty every slot of an exact copy its owner no longer has, or has as a wrapped
 * present, in every preset. Returns how many. Part of `pruneLoadout`, which
 * every path that takes a copy away calls in its own transaction.
 */
export async function takeOffLostCopies(
	userId: string | mongoose.Types.ObjectId,
	session?: mongoose.ClientSession
): Promise<number> {
	const rows = await LoadoutSlotModel.find(
		{ slot: { $in: EXACT_COPY_SLOT_IDS }, userId },
		{ inventoryId: 1 },
		{ session }
	).lean();
	if (rows.length === 0) {
		return 0;
	}
	const picked = rows.flatMap((row) => row.inventoryId ?? []);
	const kept = new Set(
		(
			await InventoryItemModel.distinct(
				"_id",
				{ _id: { $in: picked }, userId, ...NOT_WRAPPED },
				{ session }
			)
		).map(String)
	);
	const gone = rows.filter((row) => !kept.has(String(row.inventoryId)));
	if (gone.length === 0) {
		return 0;
	}
	const { deletedCount } = await LoadoutSlotModel.deleteMany(
		{ _id: { $in: gone.map((row) => row._id) } },
		{ session }
	);
	return deletedCount;
}
