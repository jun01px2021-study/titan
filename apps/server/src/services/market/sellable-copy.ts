// Which copy "Sell" on an item's page offers (#1525): the rules of a listing
// (./listings.ts) as a read. A copy that is listed or in a game has left the
// inventory, so it is never found here.
import { InventoryItemModel } from "@hype/db";

import { NOT_BROKEN } from "../inventory/broken";
import { NOT_WRAPPED } from "../inventory/wrapped";
import type { ObjectId } from "./common";
import {
	askBlockReason,
	marketBlockReason,
	type TradableDef,
} from "./tradable";

/**
 * The newest copy of `def` that `userId` can list, or null. An Unusual one
 * (#1724) only when there is no plain copy. Never a pet (#1608): its owner
 * picks the one to sell in the inventory, where they see which it is.
 */
export async function sellableCopyId(
	def: TradableDef & { _id: ObjectId },
	userId: ObjectId
): Promise<string | null> {
	if (marketBlockReason(def) || askBlockReason(def)) {
		return null;
	}
	const copy = await InventoryItemModel.findOne(
		{
			...NOT_BROKEN,
			...NOT_WRAPPED,
			favourite: { $ne: true },
			itemId: def._id,
			userId,
		},
		{ _id: 1 }
	)
		.sort({ unusual: 1, shiny: 1, _id: -1 })
		.lean();
	return copy ? String(copy._id) : null;
}
