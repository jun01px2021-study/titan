// The item gateway for copies in a collection book (#1821). A slotted copy is
// held like one in a game (./item-gateway-hold.ts): it leaves the inventory
// for a BankItem row locked for its book entry, so every path that trades,
// sells, wears, uses, gifts, crafts or deletes a copy no longer finds it. The
// row keeps all that is on the copy, and the history tells both moves:
//   holdForBook      banked     (inventory row -> held row)
//   returnFromBook   unbanked   (held row -> the owner's inventory)
import {
	BANK_COPY_FIELDS,
	BankItemModel,
	InventoryItemModel,
	type mongoose,
} from "@hype/db";

import { isBroken, NOT_BROKEN } from "./broken";
import { type InventoryRowLean, pickCopyData } from "./item-gateway";
import {
	type HoldRef,
	holdFilter,
	leaveHold,
	type ReleasedCopy,
} from "./item-gateway-hold";
import { recordItemEvents } from "./item-history";
import { isWrapped, NOT_WRAPPED } from "./wrapped";

type ObjectId = mongoose.Types.ObjectId;
type ClientSession = mongoose.ClientSession;
type Id = string | ObjectId;

/** `via` of the history entries of the book. */
export const BOOK_VIA = "collection";
/** What holds a copy in a book: its CollectionSlot. */
export const BOOK_REF = "CollectionSlot";

const bookRef = (slotId: Id): HoldRef => ({
	refId: slotId,
	refType: BOOK_REF,
});

/** The copy a book entry points to. */
export interface BookCopy {
	heldItemId: ObjectId;
	serial: number;
}

/** Take the one copy out of the inventory row; false when a race took it. */
async function leaveInventory(
	row: InventoryRowLean,
	isStack: boolean,
	session: ClientSession
): Promise<boolean> {
	const mine = {
		_id: row._id,
		userId: row.userId,
		...NOT_BROKEN,
		...NOT_WRAPPED,
	};
	if (isStack) {
		const taken = await InventoryItemModel.updateOne(
			{ ...mine, quantity: { $gte: 2 } },
			{ $inc: { quantity: -1 } },
			{ session }
		);
		return taken.modifiedCount === 1;
	}
	const gone = await InventoryItemModel.deleteOne(
		// Not a stack by now (an imported row may have no quantity at all).
		{ ...mine, quantity: { $not: { $gte: 2 } } },
		{ session }
	);
	return gone.deletedCount === 1;
}

/**
 * Put the owner's copy `inventoryId` into the book entry `slotId`. An old
 * stack (quantity above 1) gives one unit, a copy of its own from then on.
 * The copy does not change hands, so a hold (#483) or the heart does not stop
 * it: both stay on it. Null when there is no such copy to take.
 */
export async function holdForBook(
	userId: Id,
	inventoryId: Id,
	slotId: ObjectId,
	session: ClientSession
): Promise<BookCopy | null> {
	const row = await InventoryItemModel.findOne(
		{ _id: inventoryId, userId },
		null,
		{ session }
	).lean<InventoryRowLean & { wrap?: unknown }>();
	// An empty stack (quantity 0) is no copy.
	if (!row || (row.quantity ?? 1) < 1 || isBroken(row) || isWrapped(row)) {
		return null;
	}
	const isStack = (row.quantity ?? 1) > 1;
	if (!(await leaveInventory(row, isStack, session))) {
		return null;
	}
	const [serial] = await recordItemEvents(
		[
			{
				event: "banked",
				holderId: row.userId,
				location: "bank",
				ref: { id: slotId, type: BOOK_REF },
				// A unit of a stack is a new copy: no serial yet.
				row: isStack ? { ...row, quantity: 1, serial: null } : row,
				rowLocation: "inventory",
				via: BOOK_VIA,
			},
		],
		session
	);
	const [held] = await BankItemModel.insertMany(
		[
			{
				depositedAt: new Date(),
				itemId: row.itemId,
				...pickCopyData(row, BANK_COPY_FIELDS),
				...(row.favourite ? { favourite: true } : {}),
				...(row.heldUntil ? { heldUntil: row.heldUntil } : {}),
				locked: true,
				lockRef: { refId: slotId, refType: BOOK_REF },
				serial,
				// The stack keeps its row; only a whole row gets its id back later.
				...(isStack
					? {}
					: {
							sourceInventoryItemId: row._id,
							sourceInventoryLegacyId:
								typeof row.legacyId === "number" ? row.legacyId : undefined,
						}),
				steamId: row.steamId ?? undefined,
				userId: row.userId,
			},
		],
		{ session }
	);
	if (!held || serial === undefined) {
		throw new Error("item gateway: the book did not get its copy");
	}
	return { heldItemId: held._id, serial };
}

/** Give the copy of a book entry back to its owner. Null when it has none. */
export async function returnFromBook(
	slotId: Id,
	session: ClientSession
): Promise<ReleasedCopy | null> {
	const [copy] = await leaveHold(
		holdFilter(bookRef(slotId)),
		null,
		(row) => ({
			event: "unbanked",
			holderId: row.userId,
			ref: { id: slotId, type: BOOK_REF },
			via: BOOK_VIA,
		}),
		session
	);
	return copy ?? null;
}
