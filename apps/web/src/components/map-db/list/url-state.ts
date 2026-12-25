import {
	isMapMode,
	MAP_DEFAULT_SORT,
	MAP_ROWS,
	MAP_SEARCH_MAX,
	MAP_SORTS,
	type MapMode,
	type MapRow,
	type MapSort,
} from "@hype/contracts/maps-limits";

/** What the map list shows, kept in the URL as `?sort=&mode=&q=`. */
export interface MapListState {
	mode: MapMode | null;
	q: string;
	sort: MapSort;
}

/** The names in "Sort by"; a row above the list has the name of its order. */
export const SORT_LABEL: Record<MapSort, string> = {
	alltime: "Most played of all time",
	name: "A to Z",
	newest: "New on our servers",
	played: "Most played in 30 days",
	players: "Playing now",
	rating: "Top rated",
	updated: "Just updated",
	week: "Popular this week",
};

/** Sorts in the order the menu lists them. */
export const SORT_OPTIONS: readonly MapSort[] = ["played", ...MAP_ROWS, "name"];

type SearchParams = Record<string, string | string[] | undefined>;

const SPACES = /\s+/g;

const first = (value: string | string[] | undefined): string =>
	(Array.isArray(value) ? value[0] : value) ?? "";

const isSort = (value: string): value is MapSort =>
	(MAP_SORTS as readonly string[]).includes(value);

/** Reads the page's search params; anything unknown falls back to the default. */
export function parseListState(params: SearchParams): MapListState {
	const sort = first(params.sort).toLowerCase();
	const mode = first(params.mode).toLowerCase();
	const q = first(params.q)
		.replace(SPACES, " ")
		.trim()
		.slice(0, MAP_SEARCH_MAX);
	return {
		mode: isMapMode(mode) ? mode : null,
		q,
		sort: isSort(sort) ? sort : MAP_DEFAULT_SORT,
	};
}

/** True when a search or a mode narrows the list. */
export function isFiltered(state: MapListState): boolean {
	return state.mode !== null || state.q !== "";
}

/** The query string for a state, defaults left out ("" for the plain list). */
export function listQuery(state: MapListState): string {
	const params = new URLSearchParams();
	if (state.sort !== MAP_DEFAULT_SORT) {
		params.set("sort", state.sort);
	}
	if (state.mode) {
		params.set("mode", state.mode);
	}
	if (state.q) {
		params.set("q", state.q);
	}
	return params.toString();
}

/** `/maps` with the state, after applying `patch`. */
export function listHref(
	state: MapListState,
	patch: Partial<MapListState> = {}
): string {
	const qs = listQuery({ ...state, ...patch });
	return qs ? `/maps?${qs}` : "/maps";
}

/** The full list on the page, below the rows. */
export const ALL_MAPS_ID = "all-maps";

/** "See all" of a row: the list in the row's order and mode. */
export const rowHref = (state: MapListState, row: MapRow): string =>
	`${listHref(state, { q: "", sort: row })}#${ALL_MAPS_ID}`;

/** Query for GET /api/maps (the API gets the sort even when it is the default). */
export function apiQuery(
	state: MapListState,
	cursor: string | null = null
): Record<string, string | undefined> {
	return {
		cursor: cursor ?? undefined,
		mode: state.mode ?? undefined,
		q: state.q || undefined,
		sort: state.sort,
	};
}
