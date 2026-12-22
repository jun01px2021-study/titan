// The view of the inventory grid: what it asks the server for, page by page.
import { INVENTORY_FIRST_PAGE } from "./constants";
import type { InventoryMode, InventoryPage } from "./types";

/** What the grid shows: part of the query key, and what the server is asked. */
export interface GridView {
	category: string;
	/** Only the new items (#226). */
	fresh: boolean;
	mode: InventoryMode;
	order: number;
	search: string;
}

/** The view the server page already fetched (see `initialPage`). */
export const isFirstView = (view: GridView) =>
	view.category === INVENTORY_FIRST_PAGE.category &&
	view.order === INVENTORY_FIRST_PAGE.order &&
	!(view.search || view.fresh);

export const pageParams = (view: GridView, page: number) => ({
	category: view.category,
	limit: INVENTORY_FIRST_PAGE.limit,
	mode: view.mode,
	order: view.order,
	page,
	search: view.search || undefined,
	unseen: view.fresh ? 1 : undefined,
});

export const nextPageOf = (last: InventoryPage) =>
	last.page < last.pages ? last.page + 1 : undefined;
