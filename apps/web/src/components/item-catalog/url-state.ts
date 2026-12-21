// The item catalog's list state (#1078) <-> the URL: `/items?q=&type=&
// quality=&source=&season=&tradable=&sort=&page=`. Every filter is a
// navigation, so Back and Forward step through them.
import {
	CATALOG_ORDER_VALUES,
	CATALOG_SOURCE_IDS,
	type CatalogOrder,
	type CatalogSource,
	type CatalogTradable,
	DEFAULT_CATALOG_ORDER,
} from "@hype/contracts/item-catalog";

/** What the catalog shows. Empty strings mean "any". */
export interface CatalogListState {
	page: number;
	q: string;
	quality: string;
	season: string;
	sort: CatalogOrder;
	source: CatalogSource | "";
	tradable: CatalogTradable;
	type: string;
}

export const DEFAULT_LIST_STATE: CatalogListState = {
	page: 1,
	q: "",
	quality: "",
	season: "",
	sort: DEFAULT_CATALOG_ORDER,
	source: "",
	tradable: "",
	type: "",
};

/** The API's limits on the free text filters (catalogQuerySchema). */
export const SEARCH_MAX = 100;
const FACET_MAX = 60;
const PAGE_MAX = 10_000;

type SearchParams = Record<string, string | string[] | undefined>;

const SPACES = /\s+/g;

const first = (value: string | string[] | undefined): string =>
	((Array.isArray(value) ? value[0] : value) ?? "").replace(SPACES, " ").trim();

const isOrder = (value: string): value is CatalogOrder =>
	(CATALOG_ORDER_VALUES as readonly string[]).includes(value);

const isSource = (value: string): value is CatalogSource =>
	(CATALOG_SOURCE_IDS as readonly string[]).includes(value);

const isTradable = (value: string): value is CatalogTradable =>
	value === "yes" || value === "no";

/** Reads the page's search params; anything unknown falls back to the default. */
export function parseCatalogState(params: SearchParams): CatalogListState {
	const sort = first(params.sort).toLowerCase();
	const source = first(params.source);
	const tradable = first(params.tradable).toLowerCase();
	const page = Number.parseInt(first(params.page), 10);
	return {
		page: Number.isFinite(page) && page >= 1 ? Math.min(page, PAGE_MAX) : 1,
		q: first(params.q).slice(0, SEARCH_MAX),
		quality: first(params.quality).slice(0, 40),
		season: first(params.season).slice(0, FACET_MAX),
		sort: isOrder(sort) ? sort : DEFAULT_CATALOG_ORDER,
		source: isSource(source) ? source : "",
		tradable: isTradable(tradable) ? tradable : "",
		type: first(params.type).slice(0, FACET_MAX),
	};
}

/** Filters that are on (the sort and the page are not filters). */
export function activeFilters(state: CatalogListState): number {
	return [
		state.type,
		state.quality,
		state.source,
		state.season,
		state.tradable,
	].filter(Boolean).length;
}

/** True when a search or a filter narrows the list. */
export const isFiltered = (state: CatalogListState): boolean =>
	state.q !== "" || activeFilters(state) > 0;

/** The query string for a state, defaults left out ("" for the plain list). */
export function catalogQuery(state: CatalogListState): string {
	const params = new URLSearchParams();
	if (state.q) {
		params.set("q", state.q);
	}
	for (const key of [
		"type",
		"quality",
		"source",
		"season",
		"tradable",
	] as const) {
		if (state[key]) {
			params.set(key, state[key]);
		}
	}
	if (state.sort !== DEFAULT_CATALOG_ORDER) {
		params.set("sort", state.sort);
	}
	if (state.page > 1) {
		params.set("page", String(state.page));
	}
	return params.toString();
}

/**
 * `/items` with the state after `patch`. A patch that changes anything but
 * the page starts again at page 1.
 */
export function catalogListHref(
	state: CatalogListState,
	patch: Partial<CatalogListState> = {}
): string {
	const page = "page" in patch ? (patch.page ?? 1) : 1;
	const qs = catalogQuery({ ...state, ...patch, page });
	return qs ? `/items?${qs}` : "/items";
}

/** Query for GET /api/items/catalog (catalogQuerySchema's names). */
export function catalogApiQuery(
	state: CatalogListState
): Record<string, string | undefined> {
	return {
		order: state.sort,
		page: state.page > 1 ? String(state.page) : undefined,
		quality: state.quality || undefined,
		search: state.q || undefined,
		season: state.season || undefined,
		source: state.source || undefined,
		tradable: state.tradable || undefined,
		type: state.type || undefined,
	};
}
