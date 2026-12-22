// The inventory's view in the address bar (/inventory?category=Chest&q=hat), so
// it can be linked, and survives a reload and Back. Pure (bun-tested).
import {
	INVENTORY_FIRST_PAGE,
	INVENTORY_ORDERS,
	ITEM_CATEGORIES,
} from "./constants";

/** Every item, the default view: no `category` in the address. */
export const ANY = "Any";

/** Profile cosmetics (Flair and the Wardrobe kinds); own backpack only. */
export const COSMETICS = "Cosmetics";

/**
 * Chests. On your own backpack this is where they are opened (#1335; until
 * then /arcade/chests, which redirects here).
 */
export const CHESTS = "Chest";

/** The category chips: on your own backpack Cosmetics and Chests come first. */
export function inventoryCategories(isMine: boolean): string[] {
	return isMine
		? [
				ANY,
				COSMETICS,
				CHESTS,
				...ITEM_CATEGORIES.filter((name) => name !== CHESTS),
			]
		: [ANY, ...ITEM_CATEGORIES];
}

/** The category an address asks for ("Any" for none or one it cannot show). */
export function categoryFromParam(
	param: string | null | undefined,
	isMine: boolean
): string {
	const wanted = param?.trim().toLowerCase();
	if (!wanted) {
		return ANY;
	}
	const name = wanted === "chests" ? "chest" : wanted;
	return (
		inventoryCategories(isMine).find((c) => c.toLowerCase() === name) ?? ANY
	);
}

/** `query` with the category set; the other parameters stay. */
export function withCategory(query: string, category: string): string {
	return withParams(query, { category: category === ANY ? null : category });
}

/** The grid's search, sort and "new only" filter. */
export interface GridFilters {
	fresh: boolean;
	order: number;
	search: string;
}

/** What an address asks for; a sort the site does not know is the default. */
export function filtersFromParams(
	params: Pick<URLSearchParams, "get">
): GridFilters {
	const order = Number(params.get("sort"));
	return {
		fresh: params.get("new") === "1",
		order: INVENTORY_ORDERS.some(([value]) => value === order)
			? order
			: INVENTORY_FIRST_PAGE.order,
		search: params.get("q") ?? "",
	};
}

/** `query` with the filters set, the defaults left out; the rest stays. */
export function withFilters(query: string, filters: GridFilters): string {
	return withParams(query, {
		new: filters.fresh ? "1" : null,
		q: filters.search.trim() || null,
		sort:
			filters.order === INVENTORY_FIRST_PAGE.order
				? null
				: String(filters.order),
	});
}

/** `query` with these parameters set, or taken out where they are null. */
function withParams(
	query: string,
	values: Record<string, string | null>
): string {
	const params = new URLSearchParams(query);
	for (const [name, value] of Object.entries(values)) {
		if (value === null) {
			params.delete(name);
		} else {
			params.set(name, value);
		}
	}
	const text = params.toString();
	return text ? `?${text}` : "";
}
