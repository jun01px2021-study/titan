// The store items of TF2's own Unusual effects, taunts and stances (#1888).
// There are about a thousand and TF2 adds more, so none is written ahead: the
// first unlock of one writes its item, in the same transaction. The id comes
// from the look, so there is never a second item of one. From then on its
// copies are ordinary items; only the shop's lists leave them out
// (../commerce/items.ts): they are sold in the Loadout's picker.
import { createHash } from "node:crypto";
import {
	SITE_ITEM_TYPE,
	siteItemFunction,
	siteItemOfFunction,
	TF2_WARDROBE_FUNCTION,
} from "@hype/contracts/site-items";
import {
	KIND_LABEL,
	priceCents,
	type WardrobeItem,
} from "@hype/contracts/wardrobe-catalog";
import { tf2Wardrobe } from "@hype/contracts/wardrobe-tf2";
import { mongoose, StoreItemModel } from "@hype/db";

import { WARDROBE_QUALITY } from "./wardrobe-quality";

type ObjectId = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

const functionOf = (id: string) => siteItemFunction({ id, source: "wardrobe" });

/** The store item id of a TF2 look: always the same one for the same look. */
export const tf2LookItemId = (id: string): ObjectId =>
	new mongoose.Types.ObjectId(
		createHash("sha256").update(functionOf(id)).digest("hex").slice(0, 24)
	);

/** Writes the store item of a TF2 look, unless it is there. */
export async function ensureTf2LookItem(
	item: WardrobeItem,
	session: Session
): Promise<ObjectId> {
	const _id = tf2LookItemId(item.id);
	if (!(await StoreItemModel.exists({ _id }).session(session))) {
		await StoreItemModel.create(
			[
				{
					_id,
					description: `${KIND_LABEL[item.kind]}. ${item.blurb}`,
					function: functionOf(item.id),
					image: item.image,
					maxLevel: 100,
					minLevel: 1,
					name: item.name,
					price: priceCents(item),
					quality: WARDROBE_QUALITY[item.kind],
					type: SITE_ITEM_TYPE,
				},
			],
			{ session }
		);
	}
	return _id;
}

/** The TF2 looks with a store item, by their own id: those of `ids`, or all. */
export async function tf2LookItems(
	ids?: readonly string[],
	session?: Session
): Promise<[string, ObjectId][]> {
	const wanted = ids?.filter(tf2Wardrobe).map(tf2LookItemId);
	if (wanted?.length === 0) {
		return [];
	}
	const rows = await StoreItemModel.find(
		{
			...(wanted ? { _id: { $in: wanted } } : {}),
			function: TF2_WARDROBE_FUNCTION,
			type: SITE_ITEM_TYPE,
		},
		{ function: 1 },
		{ session }
	).lean<{ _id: ObjectId; function: string }[]>();
	return rows.flatMap((row) => {
		const id = siteItemOfFunction(row.function)?.id;
		return id ? [[id, row._id] as [string, ObjectId]] : [];
	});
}
