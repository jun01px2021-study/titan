// The item gateway for the wear of a kept weapon (#1599). Both functions change
// the row in place (same `_id`, same owner, same serial): wear only goes down,
// and a weapon that breaks stays in the inventory as Broken for good, with its
// one item history entry in the same transaction. Which reports count is
// decided by the caller (services/game/items/weapon-wear.ts).
import { InventoryItemModel, type mongoose } from "@hype/db";

import { NOT_BROKEN } from "./broken";
import type { InventoryRowLean } from "./item-gateway-rows";
import { keepSerial } from "./item-gateway-wrap";
import { type ItemRef, recordItemEvents } from "./item-history";

type ObjectId = mongoose.Types.ObjectId;
type ClientSession = mongoose.ClientSession;
type Id = string | ObjectId;

/**
 * Lower the durability of a kept weapon `userId` owns to `durability`; a copy
 * already at or below it stays (no number yet is full). True when it changed.
 */
export async function wearDownCopy(
	rowId: Id,
	userId: Id,
	durability: number,
	session: ClientSession
): Promise<boolean> {
	const field = "weapon.durability";
	const above = [{ [field]: { $gt: durability } }, { [field]: null }];
	const filter = { $or: above, _id: rowId, userId, weapon: { $ne: null } };
	const res = await InventoryItemModel.updateOne(
		filter as Record<string, unknown>,
		{ $set: { [field]: durability } },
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
