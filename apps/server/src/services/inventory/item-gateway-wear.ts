// The item gateway for the wear of a kept weapon (#1599). Every function changes
// the row in place (same `_id`, same owner, same serial): wear goes down, only a
// kit puts it up again (#1658), and a weapon that breaks stays in the inventory
// as Broken for good, with its one item history entry in the same transaction.
// Which reports count is decided by the caller
// (services/game/items/weapon-wear.ts), and what a kit does by
// ./weapon-repair.ts, whose spent kit has the history entry of the repair.
import { InventoryItemModel, type mongoose } from "@hype/db";

import { NOT_BROKEN } from "./broken";
import type { InventoryRowLean } from "./item-gateway-rows";
import { keepSerial } from "./item-gateway-wrap";
import { type ItemRef, recordItemEvents } from "./item-history";
import { NOT_WRAPPED } from "./wrapped";

type ObjectId = mongoose.Types.ObjectId;
type ClientSession = mongoose.ClientSession;
type Id = string | ObjectId;

/** Filter part: only a copy that was repaired this often (never repaired has no number). */
export const repairedTimes = (repairs: number) => ({
	"weapon.repairs": repairs > 0 ? repairs : { $in: [null, 0] },
});

/** A copy as it was read: how often it had been repaired then. */
interface ReadCopy {
	_id: Id;
	repairs: number;
}

/**
 * Lower the durability of a kept weapon `userId` owns to `durability`; a copy
 * already at or below it stays (no number yet is full), and so does one that
 * was repaired since it was read. True when it changed.
 */
export async function wearDownCopy(
	copy: ReadCopy,
	userId: Id,
	durability: number,
	session: ClientSession
): Promise<boolean> {
	const field = "weapon.durability";
	const above = [{ [field]: { $gt: durability } }, { [field]: null }];
	const filter = {
		$or: above,
		_id: copy._id,
		userId,
		weapon: { $ne: null },
		...repairedTimes(copy.repairs),
	};
	const res = await InventoryItemModel.updateOne(
		filter as Record<string, unknown>,
		{ $set: { [field]: durability } },
		{ session }
	);
	return res.modifiedCount > 0;
}

/**
 * Set the durability a kit gave a kept weapon `userId` owns, and count the
 * repair, so wear reported from before it changes nothing. The copy keeps the
 * hold of the kit (#483). False when it broke, was wrapped or was repaired
 * since it was read; then nothing was written.
 */
export async function repairCopy(
	copy: ReadCopy,
	userId: Id,
	durability: number,
	session: ClientSession,
	heldUntil?: Date
): Promise<boolean> {
	const filter = {
		_id: copy._id,
		userId,
		weapon: { $ne: null },
		...repairedTimes(copy.repairs),
		...NOT_BROKEN,
		...NOT_WRAPPED,
	};
	const res = await InventoryItemModel.updateOne(
		filter as Record<string, unknown>,
		{
			$inc: { "weapon.repairs": 1 },
			$set: { "weapon.durability": durability },
			...(heldUntil ? { $max: { heldUntil } } : {}),
		},
		{ session }
	);
	return res.modifiedCount > 0;
}

/**
 * Mark a kept weapon `userId` owns as broken, with nothing left of it. `extra`
 * adds conditions the row must still meet (its source, not wrapped). Null when
 * nothing matched or it is broken already; then nothing was written.
 */
export async function breakCopy(
	rowId: Id,
	userId: Id,
	ref: ItemRef,
	session: ClientSession,
	extra: Record<string, unknown> = {}
): Promise<InventoryRowLean | null> {
	const filter = {
		...extra,
		_id: rowId,
		userId,
		weapon: { $ne: null },
		...NOT_BROKEN,
	};
	const before = await InventoryItemModel.findOneAndUpdate(
		filter as Record<string, unknown>,
		{ $set: { "weapon.brokenAt": new Date(), "weapon.durability": 0 } },
		{ returnDocument: "before", session }
	).lean<InventoryRowLean>();
	if (!before) {
		return null;
	}
	const [serial] = await recordItemEvents(
		[
			{
				actorId: userId,
				event: "broken",
				holderId: userId,
				location: "inventory",
				ref,
				row: before,
				rowLocation: "inventory",
				via: "worn-out",
			},
		],
		session
	);
	await keepSerial(before, serial, session);
	return before;
}
