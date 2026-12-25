// The copies behind listing ids (#1621): a sale row and a new listing know
// their listing, and the listing keeps the whole copy it sells or sold.
import type { ItemCopyView } from "@hype/contracts/item-copy";
import { InventoryItemModel, MarketListingModel } from "@hype/db";

import type { MarkRead } from "../inventory/copy-marks";
import { copyViews, listedCopy } from "../inventory/item-copies";
import type { Id, ObjectId, Session } from "./common";
import type { ListingLean } from "./listing-views";

interface ListedLean {
	_id: ObjectId;
	itemId: ObjectId;
	sellerId: ObjectId;
	snapshot?: MarkRead | null;
}

/** Each listing's copy as `viewerId` sees it (null: anybody), by listing id. */
export async function listingCopies(
	listingIds: readonly (Id | null | undefined)[],
	viewerId: Id | null,
	session: Session | null = null
): Promise<Map<string, ItemCopyView>> {
	const ids = listingIds.filter((id) => id !== null && id !== undefined);
	if (ids.length === 0) {
		return new Map();
	}
	const listings = await MarketListingModel.find(
		{ _id: { $in: ids } },
		{ itemId: 1, sellerId: 1, snapshot: 1 }
	)
		.session(session)
		.lean<ListedLean[]>();
	const views = await copyViews(listings.map(listedCopy), viewerId);
	return new Map(
		listings.map((listing, i) => [String(listing._id), views[i] ?? {}])
	);
}

/**
 * The buyer's inventory row of a listing they bought before, by the serial the
 * copy keeps (#2058). Null when the listing never knew it, or the copy has
 * left the buyer: another copy of the item never stands in for it.
 */
export async function boughtCopyId(
	{ itemId, snapshot }: Pick<ListingLean, "itemId" | "snapshot">,
	buyerId: Id,
	session: Session
): Promise<string | null> {
	const serial = snapshot?.serial;
	if (typeof serial !== "number") {
		return null;
	}
	const copy = await InventoryItemModel.findOne(
		{ itemId, serial, userId: buyerId },
		{ _id: 1 },
		{ session }
	).lean();
	return copy ? String(copy._id) : null;
}
