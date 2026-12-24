// The view of the inventory grid: what it asks the server for, page by page.
import { PRESENT_TYPE } from "@hype/contracts/gift-wrap";
import type { UnusualEffectView } from "@hype/contracts/unusual-effects";

import type { GridFilters } from "./category-url";
import { INVENTORY_FIRST_PAGE } from "./constants";
import type { InventoryMode, InventoryPage } from "./types";

/** What the grid shows: part of the query key, and what the server is asked. */
export interface GridView extends GridFilters {
	category: string;
	mode: InventoryMode;
	/** Grouped: with the presents you have not opened, each on its own. */
	presents?: boolean;
	/** One stack of an item: an Unusual effect's id, or "none" (#1724). */
	stack?: string;
}

/** True when a search or a filter besides the category is on. */
export const isNarrowed = (view: GridView) =>
	Boolean(
		view.search ||
			view.fresh ||
			view.quality ||
			view.tradable ||
			view.unusual ||
			view.book ||
			view.item ||
			view.map
	);

/**
 * The copies in one stack (#1624), with the filters that are on in `view`: the
 * plain copies of an item, or those with the same Unusual effect (#1724). The
 * copies you wrapped are a stack of their own (#1778).
 */
export const copiesView = (
	view: GridView,
	item: string,
	unusual?: UnusualEffectView | null,
	wrapped = false
): GridView => ({
	...view,
	category: wrapped ? PRESENT_TYPE : view.category,
	item,
	mode: "inspect",
	presents: undefined,
	stack: unusual ? String(unusual.id) : "none",
});

/** The view the server page already fetched, in `mode` (see `initialPage`). */
export const isFirstView = (view: GridView, mode: InventoryMode) =>
	view.mode === mode &&
	view.category === INVENTORY_FIRST_PAGE.category &&
	view.order === INVENTORY_FIRST_PAGE.order &&
	!isNarrowed(view);

export const pageParams = (view: GridView, page: number) => ({
	book: view.book || undefined,
	category: view.category,
	item: view.item || undefined,
	limit: INVENTORY_FIRST_PAGE.limit,
	map: view.map || undefined,
	mode: view.mode,
	order: view.order,
	page,
	presents: view.presents ? 1 : undefined,
	quality: view.quality || undefined,
	search: view.search || undefined,
	tradable: view.tradable ? 1 : undefined,
	unseen: view.fresh ? 1 : undefined,
	unusual: view.stack ?? (view.unusual ? "any" : undefined),
});

export const nextPageOf = (last: InventoryPage) =>
	last.page < last.pages ? last.page + 1 : undefined;
