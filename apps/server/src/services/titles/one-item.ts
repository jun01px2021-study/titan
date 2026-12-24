// A board title is ONE item (#843): when it changes hands, the copy the last
// holder gave up goes to the next one with the same serial and the same row
// id, so its item page lists every owner (../inventory/history-views.ts).
// Called by `grantIn` (./grants.ts) inside its transaction.
//
// The item gateway's parcel hand-over puts the row back: an entry `traded`
// from the last holder to the new one, or `unlocked` when the last holder won
// it again, both with `via` TITLE_MOVE_VIA. What the last holder did to the
// look of the title (paint, size) does not go with it.
import { DomainError } from "@hype/contracts/errors";
import {
	type ItemHistoryEntry,
	ItemHistoryModel,
	type mongoose,
	TitleGrantModel,
} from "@hype/db";

import { unwrapFromParcel } from "../inventory/item-gateway-parcel";
import { markCopiesNew } from "../inventory/new-copies";

type ObjectId = mongoose.Types.ObjectId;

/** `ref.type` of the history entries a grant writes. */
export const GRANT_REF = "TitleGrant";

export interface PassOnInput {
	/** The grant just opened for the new holder. */
	grantId: ObjectId;
	/** The store item of the title. */
	itemId: ObjectId;
	key: string;
	/** `TitleGrant.source` of the grants that share the one item. */
	sources: readonly string[];
	to: { steamId: string; userId: ObjectId };
}

/**
 * Hand the title's one item to `to` and return its serial. Null when there
 * is none yet (the caller makes the first copy). Throws while somebody still
 * has it: the item is never in two inventories.
 */
export async function passOnTitleItem(
	{ grantId, itemId, key, sources, to }: PassOnInput,
	session: mongoose.ClientSession
): Promise<number | null> {
	const before = await TitleGrantModel.findOne(
		{
			_id: { $ne: grantId },
			key,
			serial: { $ne: null },
			source: { $in: [...sources] },
		},
		{ serial: 1 },
		{ session }
	)
		.sort({ grantedAt: -1, _id: -1 })
		.lean<{ serial?: number | null }>();
	const serial = before?.serial;
	if (!serial) {
		return null;
	}
	const last = await ItemHistoryModel.findOne({ serial }, null, { session })
		.sort({ seq: -1 })
		.lean<ItemHistoryEntry>();
	if (!last || String(last.itemId) !== String(itemId)) {
		return null;
	}
	if (last.location !== "gone") {
		throw new DomainError(
			409,
			"TITLE_ITEM_HELD",
			"The title's item is still with its last holder."
		);
	}
	if (!(last.rowId && last.fromUserId)) {
		return null;
	}
	await unwrapFromParcel(
		[{ inventoryItemId: last.rowId, itemId, quantity: 1, serial }],
		last.fromUserId,
		to,
		{ id: grantId, type: GRANT_REF },
		session
	);
	// New for its holder also when it only comes back to them (#226).
	await markCopiesNew([last.rowId], session);
	return serial;
}
