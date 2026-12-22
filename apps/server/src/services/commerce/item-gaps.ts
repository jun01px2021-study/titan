// Pictures and descriptions of the items that were made without one (#1078).
// Every place that shows an item (the catalog, shop, inventory, collection
// book, Discord bot) reads the one StoreItem table, so filling it there fixes
// them all:
//   - a medal gets its collection drawing (contracts/medal-items.ts);
//   - a type that shares one drawn picture (a name tag, a dye...) gets that
//     picture, which the site draws in the item's own words and colour;
//   - an item with painted art under its name gets that art
//     (contracts/named-item-art.ts);
//   - an empty description of a name tag, a Chemistry Set or Battle Pass XP
//     says what the item does.
// A picture staff uploaded and a description staff wrote are kept, and an
// item no rule covers is left alone. New medals and sets get both when they
// are made; the rest (a name tag staff added without a picture) get them on
// the next run (jobs/pkg-core.ts, every 15 minutes). Idempotent.
import {
	CHEMISTRY_RARITIES,
	CHEMISTRY_SET_TYPE,
	chemistrySetDescription,
	chemistrySetName,
} from "@hype/contracts/chemistry-rules";
import { medalItemImage } from "@hype/contracts/medal-items";
import { tagFromItem } from "@hype/contracts/name-tags";
import { NAMED_ITEM_ART } from "@hype/contracts/named-item-art";
import { DRAWN_ITEM_IMAGES } from "@hype/contracts/workshop-item-image";
import { type mongoose, StoreItemModel } from "@hype/db";

import { invalidateItemCaches } from "../inventory/staff-items/audit";

type ObjectId = mongoose.Types.ObjectId;

/** No picture: the "?" placeholder of the old site (or none at all). */
const NO_PICTURE = /^\/*(?:assets\/)?images\/items\/unknown\.(?:png|gif)$/i;

const NAME_TAG_TYPES = new Set([
	"Limited Name Tag",
	"Name Tag",
	"Signature Name Tag",
]);

export interface ItemGapRow {
	description?: string | null;
	function?: string | null;
	image?: string | null;
	medalKey?: string | null;
	name?: string | null;
	quality?: string | null;
	type?: string | null;
}

export interface ItemGapFix {
	description?: string;
	image?: string;
}

function pictureOf(row: ItemGapRow): string | null {
	if (row.medalKey) {
		return medalItemImage(row.medalKey);
	}
	return (
		DRAWN_ITEM_IMAGES[row.type ?? ""] ?? NAMED_ITEM_ART[row.name ?? ""] ?? null
	);
}

function chemistryDescription(row: ItemGapRow): string | null {
	const rarity = CHEMISTRY_RARITIES.find((r) => r === row.quality);
	const name = row.name ?? "";
	const prefix = rarity ? chemistrySetName(rarity, "") : "";
	if (!(rarity && name.startsWith(prefix) && name.length > prefix.length)) {
		return null;
	}
	return chemistrySetDescription(rarity, name.slice(prefix.length));
}

function descriptionOf(row: ItemGapRow): string | null {
	const type = row.type ?? "";
	const name = row.name ?? "";
	if (NAME_TAG_TYPES.has(type)) {
		const { text } = tagFromItem({ function: row.function, name });
		return text
			? `Shows "${text}" next to your name in game chat and on the site.`
			: null;
	}
	if (type === CHEMISTRY_SET_TYPE) {
		return chemistryDescription(row);
	}
	if (type === "Display" && name === "Battle Pass XP") {
		return "Used to level up your battle pass.";
	}
	return null;
}

/** What an item is missing and a rule can fill, null when nothing. */
export function itemGapFix(row: ItemGapRow): ItemGapFix | null {
	const fix: ItemGapFix = {};
	const image = row.image?.trim() ?? "";
	const picture = !image || NO_PICTURE.test(image) ? pictureOf(row) : null;
	if (picture) {
		fix.image = picture;
	}
	const description = row.description?.trim() ? null : descriptionOf(row);
	if (description) {
		fix.description = description;
	}
	return Object.keys(fix).length > 0 ? fix : null;
}

/** Gives every item without a picture or description the one of its kind. */
export async function fillItemGaps(): Promise<{ updated: number }> {
	const rows = await StoreItemModel.find(
		{
			$or: [
				{ image: null },
				{ image: "" },
				{ image: NO_PICTURE },
				{ description: null },
				{ description: "" },
			],
		},
		{
			description: 1,
			function: 1,
			image: 1,
			medalKey: 1,
			name: 1,
			quality: 1,
			type: 1,
		}
	).lean<(ItemGapRow & { _id: ObjectId })[]>();
	const ops = rows.flatMap((row) => {
		const fix = itemGapFix(row);
		return fix
			? [{ updateOne: { filter: { _id: row._id }, update: { $set: fix } } }]
			: [];
	});
	if (ops.length === 0) {
		return { updated: 0 };
	}
	const result = await StoreItemModel.bulkWrite(ops);
	invalidateItemCaches();
	return { updated: result.modifiedCount };
}
