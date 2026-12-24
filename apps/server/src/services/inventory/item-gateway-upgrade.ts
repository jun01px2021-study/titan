// The item gateway for the item upgrades: enchanting moves a copy to a rarer
// definition of the same item (#298), combining puts XP on it (#265). Both change
// the row in place (same `_id`, owner, serial and marks), with one item history
// entry in the same transaction. The rules and the rolls are the callers'
// (./enchant.ts, ./combine.ts).
import { InventoryItemModel, type mongoose } from "@hype/db";

import type { InventoryRowLean } from "./item-gateway-rows";
import { keepSerial } from "./item-gateway-wrap";
import { type ItemRef, recordItemEvents } from "./item-history";
import { NOT_WRAPPED } from "./wrapped";

type ClientSession = mongoose.ClientSession;
type Id = string | mongoose.Types.ObjectId;

interface CopyChange {
	event: "combined" | "enchanted";
	ref?: ItemRef;
	/** Conditions the row must still meet: the state its caller read. */
	still: Record<string, unknown>;
	update: Record<string, unknown>;
}

async function changeCopy(
	rowId: Id,
	userId: Id,
	{ event, ref, still, update }: CopyChange,
	session: ClientSession,
	itemId?: Id
): Promise<boolean> {
	const before = await InventoryItemModel.findOneAndUpdate(
		{ ...still, _id: rowId, userId, ...NOT_WRAPPED } as Record<string, unknown>,
		update,
		{ returnDocument: "before", session }
	).lean<InventoryRowLean>();
	if (!before) {
		return false;
	}
	const [serial] = await recordItemEvents(
		[
			{
				event,
				holderId: before.userId,
				location: "inventory",
				...(ref ? { ref } : {}),
				row: itemId ? { ...before, itemId } : before,
				rowLocation: "inventory",
			},
		],
		session
	);
	await keepSerial(before, serial, session);
	return true;
}

/**
 * Make a copy `userId` owns one of `to.itemId`, with what the shop's buy-back
 * counts for it now. False when it is gone or another item by then; then
 * nothing was written.
 */
export const enchantCopy = (
	copy: { _id: Id; itemId: Id },
	userId: Id,
	to: { itemId: Id; paidPrice: number },
	session: ClientSession
): Promise<boolean> =>
	changeCopy(
		copy._id,
		userId,
		{
			event: "enchanted",
			still: { itemId: copy.itemId },
			update: { $set: to },
		},
		session,
		to.itemId
	);

/**
 * Put a copy `userId` owns at a level, with the XP it has inside it. It takes
 * the longest hold of what went in (#483). False when its level changed since
 * it was read; then nothing was written.
 */
export const levelCopy = (
	copy: { _id: Id; level?: number | null; levelXp?: number | null },
	userId: Id,
	to: { heldUntil?: Date; level: number; levelXp: number },
	session: ClientSession
): Promise<boolean> => {
	const { heldUntil, ...progress } = to;
	return changeCopy(
		copy._id,
		userId,
		{
			event: "combined",
			still: { level: copy.level ?? null, levelXp: copy.levelXp ?? null },
			update: {
				$set: progress,
				...(heldUntil ? { $max: { heldUntil } } : {}),
			},
		},
		session
	);
};
