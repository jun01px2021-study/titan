// One-time change of the price review (#235): the shop sold the white
// "Name Tag: Chief" twice, for 3,999 and for 2,599. The dearer one is retired,
// as staff would do it in the Item Editor: copies players own keep working.
// A marker in `data_migrations` makes it once, so a restore by staff stays.
import { mongoose, StoreItemModel } from "@hype/db";

import { setStaffItemRetired } from "./lifecycle";
import { automaticActor } from "./workshop-backfill";

/** `data_migrations` marker. */
export const RETIRE_DUPLICATE_ID = "retire-duplicate-tag-235";
export const DUPLICATE_ITEM = "6b17c15ec0fdef37b62ce2ff";
export const KEPT_ITEM = "6b17c15cc0fdef37b62cd42b";
export const RETIRE_DUPLICATE_REASON =
	"Same tag as the cheaper Name Tag: Chief, #235";

const FIELDS = "function name price quality retiredAt type";

/** Both are there and on sale, and only the price differs. */
async function isDuplicate(): Promise<boolean> {
	const [extra, kept] = await Promise.all([
		StoreItemModel.findById(DUPLICATE_ITEM, FIELDS).lean(),
		StoreItemModel.findById(KEPT_ITEM, FIELDS).lean(),
	]);
	if (!(extra && kept) || extra.retiredAt || kept.retiredAt) {
		return false;
	}
	return (
		extra.function === kept.function &&
		extra.name === kept.name &&
		extra.quality === kept.quality &&
		extra.type === kept.type &&
		(kept.price ?? 0) > 0 &&
		(extra.price ?? 0) > (kept.price ?? 0)
	);
}

/**
 * Retires the dearer tag once. Null: done before, or no staff account to name
 * yet (the next run tries again). False: the two are no longer the same.
 */
export async function retireDuplicateTagOnce(): Promise<boolean | null> {
	const markers = mongoose.connection.collection<{
		_id: string;
		at: Date;
		retired: boolean;
	}>("data_migrations");
	if (await markers.findOne({ _id: RETIRE_DUPLICATE_ID })) {
		return null;
	}
	const actor = await automaticActor("Price review (automatic)");
	if (!actor) {
		return null;
	}
	const retired = await isDuplicate();
	if (retired) {
		await setStaffItemRetired(
			actor,
			DUPLICATE_ITEM,
			true,
			RETIRE_DUPLICATE_REASON
		);
	}
	await markers.insertOne({
		_id: RETIRE_DUPLICATE_ID,
		at: new Date(),
		retired,
	});
	return retired;
}
