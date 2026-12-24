// The item gateway for Gift Wrap presents (#1351). Wrapping a copy and
// opening it change the row in place (same `_id`, same owner, same serial),
// each with its item history entry in the same transaction, like the other
// gateway hops (./item-gateway.ts). The rules (which copies may be wrapped,
// the Gift Wrap that is spent) are in ./gift-wrap.ts.
// The two small in-place writes other gateway steps share are here too:
// `keepSerial` and `setPaidPrice`.
import { InventoryItemModel, type mongoose } from "@hype/db";

import { NOT_BROKEN } from "./broken";
import type { InventoryRowLean } from "./item-gateway";
import { type ItemRef, recordItemEvents } from "./item-history";
import type { StoredItemOrigin } from "./item-origin";

type ObjectId = mongoose.Types.ObjectId;
type ClientSession = mongoose.ClientSession;
type Id = string | ObjectId;

/** `InventoryItem.wrap` as stored. */
export interface StoredItemWrap {
	at: Date;
	by: ObjectId;
}

type WrappedRow = InventoryRowLean & { wrap?: StoredItemWrap | null };

/** Puts the serial a first move adopted onto the row. */
export async function keepSerial(
	row: InventoryRowLean,
	serial: number | undefined,
	session: ClientSession
): Promise<void> {
	if (!row.serial && serial) {
		await InventoryItemModel.updateOne(
			{ _id: row._id },
			{ $set: { serial } },
			{ session }
		);
	}
}

/**
 * What this copy cost its holder, when a part of the price moves to other
 * copies (a theme that became a set, ./theme-pieces.ts): same row, same owner.
 */
export async function setPaidPrice(
	rowId: Id,
	paidPrice: number,
	session: ClientSession
): Promise<void> {
	await InventoryItemModel.updateOne(
		{ _id: rowId },
		{ $set: { paidPrice } },
		{ session }
	);
}

/**
 * Make the row a present wrapped by its owner. `extra` adds conditions the
 * row must still meet (not favourited, not equipped). Null when the owner no
 * longer has it, or it is already a present; then nothing was written.
 */
export async function wrapCopy(
	rowId: Id,
	ownerId: ObjectId,
	ref: ItemRef,
	session: ClientSession,
	extra: Record<string, unknown> = {}
): Promise<WrappedRow | null> {
	const wrap: StoredItemWrap = { at: new Date(), by: ownerId };
	const before = await InventoryItemModel.findOneAndUpdate(
		{ ...extra, _id: rowId, userId: ownerId, wrap: null, ...NOT_BROKEN },
		{ $set: { wrap } },
		{ returnDocument: "before", session }
	).lean<WrappedRow>();
	if (!before) {
		return null;
	}
	const [serial] = await recordItemEvents(
		[
			{
				actorId: ownerId,
				event: "wrapped",
				holderId: ownerId,
				location: "inventory",
				ref,
				row: before,
				rowLocation: "inventory",
				via: "gift-wrap",
			},
		],
		session
	);
	await keepSerial(before, serial, session);
	return { ...before, wrap };
}

/**
 * Open a present its owner holds. `origin` (the wrapper's gift, when someone
 * else wrapped it) replaces the copy's origin; null keeps it. Null when the
 * owner no longer has the present; then nothing was written.
 */
export async function unwrapCopy(
	rowId: Id,
	ownerId: ObjectId,
	origin: (wrap: StoredItemWrap) => StoredItemOrigin | null,
	session: ClientSession
): Promise<WrappedRow | null> {
	const current = await InventoryItemModel.findOne(
		{ _id: rowId, userId: ownerId, wrap: { $ne: null } },
		{ wrap: 1 },
		{ session }
	).lean<{ wrap: StoredItemWrap }>();
	if (!current) {
		return null;
	}
	const gift = origin(current.wrap);
	const before = await InventoryItemModel.findOneAndUpdate(
		// The same wrap: a racing unwrap (or a re-wrap) in between loses.
		{ _id: rowId, userId: ownerId, "wrap.at": current.wrap.at },
		{ $unset: { wrap: 1 }, ...(gift ? { $set: { origin: gift } } : {}) },
		{ returnDocument: "before", session }
	).lean<WrappedRow>();
	if (!before) {
		return null;
	}
	const fromWrapper = String(current.wrap.by) !== String(ownerId);
	const [serial] = await recordItemEvents(
		[
			{
				actorId: ownerId,
				event: "unwrapped",
				...(fromWrapper ? { fromUserId: current.wrap.by } : {}),
				holderId: ownerId,
				location: "inventory",
				row: before,
				rowLocation: "inventory",
				toUserId: ownerId,
				via: "gift-wrap",
			},
		],
		session
	);
	await keepSerial(before, serial, session);
	return { ...before, ...(gift ? { origin: gift } : {}), wrap: null };
}
