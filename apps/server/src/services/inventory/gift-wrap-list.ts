// What a player can wrap now (#2060): the picker of the Gift Wrap's own window
// lists it. Every copy is asked with the rule wrapping itself uses
// (`wrapBlockReason`, ./gift-wrap.ts), so nothing is listed that is then refused.
import type { WrappableItem } from "@hype/contracts/gift-wrap";
import {
	cleanItemName,
	InventoryItemModel,
	type mongoose,
	StoreItemModel,
} from "@hype/db";

import type { TradableDef } from "../market/tradable";
import { MARK_FIELDS, type MarkRead } from "./copy-marks";
import { giftWrapItemId, wrapBlockReason } from "./gift-wrap";
import { copyViews, withCopy } from "./item-copies";
import type { Owner } from "./items";
import { wornCopyIds } from "./worn-now";
import { NOT_WRAPPED } from "./wrapped";

type ObjectId = mongoose.Types.ObjectId;

interface CopyRow extends MarkRead {
	_id: ObjectId;
	favourite?: boolean | null;
	itemId: ObjectId;
	quantity?: number | null;
}

/** A catalogue item with all the wrap rule reads, and its looks. */
interface ItemRow extends TradableDef {
	_id: ObjectId;
	image?: string | null;
	name: string;
	quality?: string | null;
}

const ITEM_FIELDS = {
	function: 1,
	image: 1,
	isGiftable: 1,
	isMarketable: 1,
	isTradable: 1,
	name: 1,
	quality: 1,
	type: 1,
} as const;

/** Every copy of `owner` that `wrapItem` takes now, newest first. */
export async function listWrappable(owner: Owner): Promise<WrappableItem[]> {
	const { userId } = owner;
	const rows = await InventoryItemModel.find(
		{ userId, ...NOT_WRAPPED },
		{
			...MARK_FIELDS,
			favourite: 1,
			itemId: 1,
			quantity: 1,
			"weapon.brokenAt": 1,
		}
	)
		.sort({ _id: -1 })
		.lean<CopyRow[]>();
	if (rows.length === 0) {
		return [];
	}
	const itemIds = new Map(rows.map((row) => [String(row.itemId), row.itemId]));
	const [items, giftWrapId, worn] = await Promise.all([
		StoreItemModel.find(
			{ _id: { $in: [...itemIds.values()] } },
			ITEM_FIELDS
		).lean<ItemRow[]>(),
		giftWrapItemId(),
		wornCopyIds(userId),
	]);
	const itemOf = new Map(items.map((item) => [String(item._id), item]));
	const free = rows.flatMap((row) => {
		const item = itemOf.get(String(row.itemId));
		// The query left the presents out.
		const copy = { ...row, wrap: null };
		const wearing = worn.has(String(row._id));
		return item && wrapBlockReason(item, copy, giftWrapId, wearing) === null
			? [{ item, row }]
			: [];
	});
	const views = await copyViews(
		free.map(({ row }) => ({ ...row, userId })),
		userId
	);
	return free.map(({ item, row }, i) =>
		withCopy(
			{
				addedAt: row._id.getTimestamp().toISOString(),
				id: String(row._id),
				image: item.image ?? "",
				itemId: String(item._id),
				name: cleanItemName(item.name),
				quality: item.quality ?? "Common",
				type: item.type ?? "Miscellaneous",
			},
			views[i]
		)
	);
}
