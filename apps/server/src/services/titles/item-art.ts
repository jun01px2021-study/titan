// The picture of title items (#1171). Every title item shows the name tag
// (TITLE_ITEM_IMAGE), which the site draws as a tag in the title's colour
// with its words on it. New titles get it when they are made (grants.ts);
// this gives it to the titles that were made without one: the role and
// board titles from before #1171 and any a staff member adds with no
// picture. A title with its own uploaded picture keeps it. Idempotent.
import { NO_ITEM_PICTURE } from "@hype/contracts/items";
import {
	TITLE_ITEM_IMAGE,
	TITLE_ITEM_TYPE,
} from "@hype/contracts/player-titles";
import { StoreItemModel } from "@hype/db";

import { invalidateItemCaches } from "../inventory/staff-items/audit";

/** Gives every title item without a picture the name tag. */
export async function giveTitlesTheirPicture(): Promise<{ updated: number }> {
	const result = await StoreItemModel.updateMany(
		{
			$or: [{ image: null }, { image: "" }, { image: NO_ITEM_PICTURE }],
			type: TITLE_ITEM_TYPE,
		},
		{ $set: { image: TITLE_ITEM_IMAGE } }
	);
	const updated = result.modifiedCount;
	if (updated > 0) {
		invalidateItemCaches();
	}
	return { updated };
}
