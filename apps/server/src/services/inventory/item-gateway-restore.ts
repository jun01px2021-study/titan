// The item gateway for the kept weapons a break deleted before #1599 kept them
// (services/game/items/broken-restore.ts, run by staff): the copy comes back to
// the player who had it with its old `_id` and serial, as Broken, and its item
// history goes on in the same transaction.
import { InventoryItemModel, ItemHistoryModel, type mongoose } from "@hype/db";
import type { KeptWeapon } from "@hype/game-contract";

import { type ItemRef, recordItemEvents } from "./item-history";

type ObjectId = mongoose.Types.ObjectId;

/** A deleted copy as it goes back, and the history entry that ended it. */
export interface BrokenCopy {
	brokenAt: Date;
	createdAt: Date;
	/** `seq` of the entry that ended it: the last one while the copy is gone. */
	endSeq: number;
	id: ObjectId;
	itemId: ObjectId;
	owner: { steamId: string; userId: ObjectId };
	ref?: ItemRef;
	serial: number;
	weapon: KeptWeapon;
}

/**
 * Put a deleted copy back as Broken. False when its history went on since that
 * entry (it is back already); then nothing was written. Two runs at once are
 * held apart by the unique serial of a row and of a history entry.
 */
export async function restoreBrokenCopy(
	copy: BrokenCopy,
	session: mongoose.ClientSession
): Promise<boolean> {
	const { id, itemId, owner, serial } = copy;
	const later = await ItemHistoryModel.findOne(
		{ seq: { $gt: copy.endSeq }, serial },
		{ _id: 1 },
		{ session }
	).lean();
	if (later) {
		return false;
	}
	await InventoryItemModel.insertMany(
		[
			{
				_id: id,
				createdAt: copy.createdAt,
				itemId,
				quantity: 1,
				serial,
				steamId: owner.steamId,
				unseen: true,
				userId: owner.userId,
				weapon: { ...copy.weapon, brokenAt: copy.brokenAt, durability: 0 },
			},
		],
		{ session }
	);
	await recordItemEvents(
		[
			{
				event: "broken",
				holderId: owner.userId,
				location: "inventory",
				ref: copy.ref,
				row: { _id: id, itemId, serial, userId: owner.userId },
				rowLocation: "inventory",
				via: "restored",
			},
		],
		session
	);
	return true;
}
