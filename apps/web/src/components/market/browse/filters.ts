// Marketplace filters <-> the page link (shared by the server page and the
// client view, so a filtered view can be shared and survives Back) and the
// query of GET /api/market/browse. Pure.
import { typeFilterOf } from "@hype/contracts/item-type-filter";
import {
	BROWSE_DEFAULT_SORT,
	BROWSE_MAX_PRICE,
	BROWSE_MODES,
	BROWSE_PAGE_SIZE,
	BROWSE_SEARCH_MAX,
	BROWSE_SORTS,
	type BrowseMode,
	type BrowseSort,
} from "@hype/contracts/market-browse-limits";
import { dollarInputToCents } from "@hype/contracts/money";
import { MAX_PAGE } from "@hype/contracts/pagination";
import { PET_GENDERS, type PetGender } from "@hype/contracts/pets/gender";

import { MARKET_SECTIONS, type MarketSection } from "@/config/market-sections";

export const SORT_LABELS: Record<BrowseSort, string> = {
	count: "Most for sale",
	name: "Name",
	price_asc: "Price low to high",
	price_desc: "Price high to low",
	recent: "Recently listed",
};

export const MODE_LABELS: Record<BrowseMode, string> = {
	any: "Any",
	credits: "For credits",
	items: "For items",
};

export interface MarketFilters {
	/** Only what the viewer's credits cover (signed in). */
	afford: boolean;
	/** Only pets with a copy of this gender for sale (#2017); "" for all. */
	gender: "" | PetGender;
	/** Highest lowest price, dollars as typed ("" = none). */
	max: string;
	/** Lowest lowest price, dollars as typed ("" = none). */
	min: string;
	mode: BrowseMode;
	page: number;
	q: string;
	quality: string;
	/** Only items with a Shiny copy for sale (#313). */
	shiny: boolean;
	sort: BrowseSort;
	/** Only what the viewer could trade for with items they own (signed in). */
	tradable: boolean;
	type: string;
}

export const DEFAULT_MARKET_FILTERS: MarketFilters = {
	afford: false,
	gender: "",
	max: "",
	min: "",
	mode: "any",
	page: 1,
	q: "",
	quality: "",
	shiny: false,
	sort: BROWSE_DEFAULT_SORT,
	tradable: false,
	type: "",
};

type SearchParams = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined) =>
	(Array.isArray(v) ? v[0] : v) ?? "";

/** A dollar amount from the link, kept only when the API would accept it. */
function priceText(raw: string): string {
	const cents = dollarInputToCents(raw);
	return cents !== null && cents <= BROWSE_MAX_PRICE ? raw.trim() : "";
}

/** Cents of a price field, or undefined when it is empty or not a price. */
export function priceCents(text: string): number | undefined {
	if (!text.trim()) {
		return;
	}
	const cents = dollarInputToCents(text);
	return cents !== null && cents <= BROWSE_MAX_PRICE ? cents : undefined;
}

/** Read filters from the page's search params (invalid values become defaults). */
export function parseMarketFilters(params: SearchParams): MarketFilters {
	const sort = first(params.sort);
	const mode = first(params.mode);
	const page = Number(first(params.page));
	const min = priceText(first(params.min));
	const max = priceText(first(params.max));
	const minCents = priceCents(min);
	const maxCents = priceCents(max);
	// A range the API refuses (min above max) is dropped, not sent.
	const crossed =
		minCents !== undefined && maxCents !== undefined && minCents > maxCents;
	return {
		afford: first(params.afford) === "1",
		gender: PET_GENDERS.find((name) => name === first(params.gender)) ?? "",
		max: crossed ? "" : max,
		min,
		mode: (BROWSE_MODES as readonly string[]).includes(mode)
			? (mode as BrowseMode)
			: DEFAULT_MARKET_FILTERS.mode,
		page:
			Number.isInteger(page) && page >= 1 && page <= MAX_PAGE
				? page
				: DEFAULT_MARKET_FILTERS.page,
		q: first(params.q).trim().slice(0, BROWSE_SEARCH_MAX),
		quality: first(params.quality).trim().slice(0, 32),
		shiny: first(params.shiny) === "1",
		sort: (BROWSE_SORTS as readonly string[]).includes(sort)
			? (sort as BrowseSort)
			: DEFAULT_MARKET_FILTERS.sort,
		tradable: first(params.tradable) === "1",
		// "?type=Battle Cry" (the name players see) means "Battle Call", and
		// the old "?type=Profile Theme" that kind of Site Look (#1781).
		type: typeFilterOf(first(params.type).trim().slice(0, 48)),
	};
}

/** Query string for `filters`, leaving defaults out ("" when all default). */
export function marketFiltersQuery(filters: MarketFilters): string {
	const qs = new URLSearchParams();
	const text: [string, string][] = [
		["q", filters.q],
		["type", filters.type],
		["quality", filters.quality],
		["gender", filters.gender],
		["min", filters.min],
		["max", filters.max],
	];
	for (const [key, value] of text) {
		if (value) {
			qs.set(key, value);
		}
	}
	if (filters.mode !== DEFAULT_MARKET_FILTERS.mode) {
		qs.set("mode", filters.mode);
	}
	if (filters.afford) {
		qs.set("afford", "1");
	}
	if (filters.tradable) {
		qs.set("tradable", "1");
	}
	if (filters.shiny) {
		qs.set("shiny", "1");
	}
	if (filters.sort !== DEFAULT_MARKET_FILTERS.sort) {
		qs.set("sort", filters.sort);
	}
	if (filters.page !== 1) {
		qs.set("page", String(filters.page));
	}
	return qs.toString();
}

/* ------------------------------ the whole view ----------------------------- */

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

/** Everything of the market page that lives in its link. */
export interface MarketView {
	filters: MarketFilters;
	/** `?sell=<inventoryItemId>`: the sell dialog is open with that copy picked. */
	sell: string;
	/** The section, which is the path of the link. */
	tab: MarketSection;
}

/** The view of the page at `tab`'s address with these search params. */
export function parseMarketView(
	params: SearchParams,
	tab: MarketSection = "listings"
): MarketView {
	const sell = first(params.sell);
	return {
		filters: parseMarketFilters(params),
		sell: OBJECT_ID_RE.test(sell) ? sell : "",
		tab,
	};
}

/**
 * Query string of a view. The filters are only written on the Listings tab:
 * the other tabs do not use them.
 */
export function marketViewQuery(view: MarketView): string {
	const sell = view.sell ? `sell=${view.sell}` : "";
	const rest = view.tab === "listings" ? marketFiltersQuery(view.filters) : "";
	return [sell, rest].filter(Boolean).join("&");
}

/** The address of a view: its section's path and its query. */
export function marketViewHref(view: MarketView): string {
	const { path } = MARKET_SECTIONS[view.tab];
	const qs = marketViewQuery(view);
	return qs ? `${path}?${qs}` : path;
}

/** `location.search` as the record `parseMarketView` reads. */
export function searchToParams(search: string): SearchParams {
	const out: Record<string, string> = {};
	for (const [key, value] of new URLSearchParams(search)) {
		if (!(key in out)) {
			out[key] = value;
		}
	}
	return out;
}

/** A viewer-dependent filter is on: the answer is not the same for everyone. */
export const isPersonal = (filters: MarketFilters): boolean =>
	filters.afford || filters.tradable;

/**
 * Query of `GET /api/market/browse` for `filters`: the same on the server
 * page and in the client view, so the server's answer seeds the client query.
 * The personal filters are only sent for a signed-in viewer.
 */
export function browseApiQuery(
	filters: MarketFilters,
	{ signedIn }: { signedIn: boolean }
): Record<string, string | number | undefined> {
	const minPrice = priceCents(filters.min);
	const maxPrice = priceCents(filters.max);
	// The API refuses a minimum above the maximum: the maximum gives way.
	const crossed =
		minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice;
	return {
		afford: signedIn && filters.afford ? "1" : undefined,
		gender: filters.gender || undefined,
		limit: BROWSE_PAGE_SIZE,
		maxPrice: crossed ? undefined : maxPrice,
		minPrice,
		mode: filters.mode === "any" ? undefined : filters.mode,
		page: filters.page,
		q: filters.q || undefined,
		quality: filters.quality || undefined,
		shiny: filters.shiny ? "1" : undefined,
		sort: filters.sort,
		tradable: signedIn && filters.tradable ? "1" : undefined,
		type: filters.type || undefined,
	};
}

/** Filters that narrow the grid (search and sort are not counted). */
export function activeFilterCount(filters: MarketFilters): number {
	return [
		filters.type,
		filters.quality,
		filters.gender,
		filters.min || filters.max,
		filters.mode !== "any",
		filters.afford,
		filters.tradable,
		filters.shiny,
	].filter(Boolean).length;
}

/** Anything narrows the grid: the empty state offers a way back. */
export const isFiltered = (filters: MarketFilters): boolean =>
	Boolean(filters.q) || activeFilterCount(filters) > 0;

/** The same view without any filter (the sort stays). */
export const clearedFilters = (filters: MarketFilters): MarketFilters => ({
	...DEFAULT_MARKET_FILTERS,
	sort: filters.sort,
});
