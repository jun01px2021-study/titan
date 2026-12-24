// The order of an inventory list (./queries.ts).
import { ITEM_QUALITIES } from "@hype/db";

import type { CatalogItem } from "./catalog-cache";
import type { SortDir } from "./sort";

export const RARITY_HIGH_FIRST = [...ITEM_QUALITIES].reverse();

/*
 * Primary order, then item_quality ASC (legacy secondary sort), then newest
 * copy first. Name / price / rarity / quality come from the item definition,
 * so every copy of one item shares them: rows are ordered by definition first
 * (a "tie class" = definitions with equal keys) and by `_id` inside a class.
 * The catalog is joined in memory (./catalog-cache) and only the copies on the
 * requested page are read from store_inventory — the old `$lookup` + `$sort`
 * over the whole backpack made each page cost O(inventory).
 */
type SortKey = (item: CatalogItem) => number | string;

const rarityOf = (item: CatalogItem) =>
	RARITY_HIGH_FIRST.indexOf(item.quality as never);

const PRIMARY: Record<number, [SortKey, SortDir] | null> = {
	1: [(i) => i.name, 1],
	2: [(i) => i.name, -1],
	3: null,
	4: null,
	5: [(i) => i.price, -1],
	6: [(i) => i.price, 1],
	7: [rarityOf, 1],
	8: [rarityOf, -1],
};

/** Copy order inside a tie class (`_id` direction). */
export const idDirection = (order: number): SortDir => (order === 4 ? 1 : -1);

const cmp = (a: number | string, b: number | string): number => {
	if (a === b) {
		return 0;
	}
	if (typeof a === typeof b) {
		return a < b ? -1 : 1;
	}
	// BSON order: numbers sort before strings.
	return typeof a === "number" ? -1 : 1;
};

/** Definition order for `order` (0 = same tie class). */
export function compareDefs(
	order: number,
	a: CatalogItem,
	b: CatalogItem
): number {
	const primary = PRIMARY[order] === undefined ? PRIMARY[1] : PRIMARY[order];
	if (!primary) {
		return 0;
	}
	const [key, dir] = primary;
	return cmp(key(a), key(b)) * dir || cmp(a.quality, b.quality);
}

export const cmpId = (a: string, b: string): number => {
	if (a === b) {
		return 0;
	}
	return a < b ? -1 : 1;
};
