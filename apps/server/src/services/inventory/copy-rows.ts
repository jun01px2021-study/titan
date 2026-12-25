// The copies of an inventory list (./queries.ts): read from the store
// inventory, and as the rows of a page.
import { InventoryItemModel, type mongoose } from "@hype/db";

import type { CatalogItem } from "./catalog-cache";
import { MARK_FIELDS, type MarkRead } from "./copy-marks";
import { keptLevel } from "./levels";
import { oid } from "./owned-counts";
import type { SortDir } from "./sort";

type ObjectId = mongoose.Types.ObjectId;

export interface CopyRow extends MarkRead {
	_id: ObjectId;
	favourite?: boolean;
	itemId: ObjectId;
	unseen?: boolean;
}

/** `limit` copies of a tie class, skipping `skip`, newest (or oldest) first. */
export function classCopies(
	match: Record<string, unknown>,
	itemIds: string[] | null,
	dir: SortDir,
	skip: number,
	limit: number
): Promise<CopyRow[]> {
	const filter = { ...match };
	if (itemIds) {
		filter.itemId =
			itemIds.length === 1
				? oid(itemIds[0] as string)
				: { $in: itemIds.map(oid) };
	}
	let query = InventoryItemModel.find(filter, {
		...MARK_FIELDS,
		favourite: 1,
		itemId: 1,
		unseen: 1,
	})
		.sort({ _id: dir })
		.limit(limit);
	if (skip > 0) {
		query = query.skip(skip);
	}
	return query.lean<CopyRow[]>();
}

/** Level, gift origin, paint, serial, styles, title size, Unusual effect, weapon wear and Gift Wrap: copies view only. A bounty head is in both. */
export interface PageRow extends MarkRead {
	count: number;
	favourite: boolean;
	id: string;
	item: CatalogItem;
	unseen?: boolean;
}

/** The copies as page rows, each with its definition from `catalog`. */
export function copyRows(
	copies: CopyRow[],
	catalog: ReadonlyMap<string, CatalogItem>
): PageRow[] {
	const rows: PageRow[] = [];
	for (const copy of copies) {
		const item = catalog.get(String(copy.itemId));
		if (item) {
			rows.push({
				bountyHead: copy.bountyHead ?? null,
				count: 1,
				customName: copy.customName ?? null,
				customText: copy.customText ?? null,
				favourite: Boolean(copy.favourite),
				id: String(copy._id),
				item,
				level: keptLevel(copy.level),
				opensAt: copy.opensAt ?? null,
				origin: copy.origin ?? null,
				paint: copy.paint ?? null,
				pet: copy.pet ?? null,
				serial: copy.serial ?? null,
				shiny: copy.shiny ?? null,
				strange: copy.strange ?? null,
				styles: copy.styles ?? null,
				titleSize: copy.titleSize ?? null,
				unseen: copy.unseen === true,
				unusual: copy.unusual ?? null,
				userId: copy.userId,
				weapon: copy.weapon ?? null,
				wrap: copy.wrap ?? null,
			});
		}
	}
	return rows;
}
