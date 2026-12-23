// The copies behind listing ids (#1621): a sale row and a new listing know
// their listing, and the listing keeps the whole copy it sells or sold.
import type { ItemCopyView } from "@hype/contracts/item-copy";
import { MarketListingModel } from "@hype/db";

import type { MarkRead } from "../inventory/copy-marks";
import { copyViews, listedCopy } from "../inventory/item-copies";
import type { Id, ObjectId, Session } from "./common";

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
