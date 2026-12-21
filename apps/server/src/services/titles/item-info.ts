// Quality and description of the title items made before #1281. New titles
// get both when they are made (grants.ts ensureTitleDefinition); this sweep
// gives them to the rest, by the rules of contracts/title-item-info.ts:
//   - a title with a key always takes its key's quality (title of the day
//     Mythic, staff Corrupted, the rest by how hard it is to get);
//   - a title without a key (a shop or custom title) is still Common only
//     when nobody chose a quality: it then goes by how many players hold one,
//     once; any other quality (staff's pick, or this sweep's) is kept;
//   - an empty description gets the title's description; one staff wrote is
//     kept.
// Runs before each role title sync (jobs/pkg-core.ts, every 15 minutes), so
// it backfills on the first run after a deploy. Idempotent: a second run
// changes nothing.

import { TITLE_ITEM_TYPE } from "@hype/contracts/player-titles";
import {
	titleItemDescription,
	titleItemQuality,
} from "@hype/contracts/title-item-info";
import {
	InventoryItemModel,
	itemSearchName,
	type mongoose,
	StoreItemModel,
} from "@hype/db";

import { invalidateItemCaches } from "../inventory/staff-items/audit";

type ObjectId = mongoose.Types.ObjectId;

export interface TitleItemRow {
	_id: ObjectId;
	description?: string | null;
	name: string;
	price?: number | null;
	quality?: string | null;
	titleKey?: string | null;
}

export interface TitleItemFix {
	description?: string;
	quality?: string;
	searchName?: string;
}

/** A title without a key whose quality nobody chose (the old default). */
const unchosenQuality = (row: TitleItemRow): boolean =>
	!row.quality || row.quality === "Common";

/**
 * What a title item is missing, null when nothing. `holders`: how many
 * players hold one (read only for titles without a key).
 */
export function titleItemFix(
	row: TitleItemRow,
	holders: number
): TitleItemFix | null {
	const fix: TitleItemFix = {};
	const key = row.titleKey || null;
	const quality =
		key || unchosenQuality(row) ? titleItemQuality(key, holders) : null;
	if (quality && quality !== (row.quality || "Common")) {
		fix.quality = quality;
		fix.searchName = itemSearchName(quality, row.name);
	}
	if (!row.description?.trim()) {
		fix.description = titleItemDescription(key, {
			forSale: (row.price ?? 0) > 0,
		});
	}
	return Object.keys(fix).length > 0 ? fix : null;
}

/** Distinct holders of each item in `itemIds`. */
async function holderCounts(
	itemIds: readonly ObjectId[]
): Promise<Map<string, number>> {
	if (itemIds.length === 0) {
		return new Map();
	}
	const rows = await InventoryItemModel.aggregate<{
		_id: ObjectId;
		holders: number;
	}>([
		{ $match: { itemId: { $in: [...itemIds] } } },
		{ $group: { _id: { itemId: "$itemId", userId: "$userId" } } },
		{ $group: { _id: "$_id.itemId", holders: { $sum: 1 } } },
	]);
	return new Map(rows.map((row) => [String(row._id), row.holders]));
}

/** Gives every title item its quality and description. */
export async function backfillTitleItemInfo(): Promise<{ updated: number }> {
	const rows = await StoreItemModel.find(
		{ type: TITLE_ITEM_TYPE },
		{ description: 1, name: 1, price: 1, quality: 1, titleKey: 1 }
	).lean<TitleItemRow[]>();
	const counts = await holderCounts(
		rows
			.filter((row) => !row.titleKey && unchosenQuality(row))
			.map((r) => r._id)
	);
	const ops = rows.flatMap((row) => {
		const fix = titleItemFix(row, counts.get(String(row._id)) ?? 0);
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
