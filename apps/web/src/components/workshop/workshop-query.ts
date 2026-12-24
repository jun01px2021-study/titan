// The filters of /workshop as its address gives them. The API refuses a word
// it does not know, so an old or mistyped link would fail the whole page: such
// a word is left out here and the rest of the link still counts (#1623).
import { MISSION_TIERS } from "@hype/contracts/staff-map-pools";

import { LENGTH_OPTIONS, RAFMOD_OPTIONS } from "./mission-list-filters";
import { SORT_OPTIONS, STATUS_OPTIONS, WORKSHOP_TYPES } from "./types";

type Params = Record<string, string | string[] | undefined>;

/** Limits of the API's list query (routes/workshop/schemas.ts). */
const SEARCH_MAX = 100;
const NAME_MAX = 64;
const PICKS_MAX = 50;
const PAGE_MAX = 10_000;
const PAGE = /^[1-9]\d{0,4}$/;

/** Sorts the list no longer offers; the API still takes them for old links. */
const OLD_SORTS = ["worst", "unpopular"];

const valuesOf = (options: readonly { value: string }[]) =>
	options.map(({ value }) => value);

/** Filters that hold one word. */
const ONE_OF: Readonly<Record<string, readonly string[]>> = {
	rafmod: valuesOf(RAFMOD_OPTIONS),
	sort: [...valuesOf(SORT_OPTIONS), ...OLD_SORTS],
};

/** Filters that hold some of these words, with commas between them. */
const SOME_OF: Readonly<Record<string, readonly string[]>> = {
	scope: ["mine", "others", "favourites"],
	statuses: valuesOf(STATUS_OPTIONS),
	tiers: MISSION_TIERS,
	types: WORKSHOP_TYPES,
	waves: valuesOf(LENGTH_OPTIONS),
};

/** Filters that hold names (of items or maps), with commas between them. */
const NAMES = ["items", "maps", "missionMaps"];

const picks = (value: string, keep: (pick: string) => boolean) =>
	value
		.split(",")
		.map((pick) => pick.trim())
		.filter((pick) => pick && keep(pick))
		.slice(0, PICKS_MAX)
		.join(",");

/** The filters of the address that the API takes. */
export function workshopQuery(params: Params): Record<string, string> {
	const query: Record<string, string> = {};
	const add = (key: string, read: (value: string) => string) => {
		const value = params[key];
		const kept = typeof value === "string" ? read(value) : "";
		if (kept) {
			query[key] = kept;
		}
	};
	add("search", (value) => value.slice(0, SEARCH_MAX));
	for (const [key, known] of Object.entries(SOME_OF)) {
		add(key, (value) => picks(value, (pick) => known.includes(pick)));
	}
	for (const key of NAMES) {
		add(key, (value) => picks(value, (pick) => pick.length <= NAME_MAX));
	}
	for (const [key, known] of Object.entries(ONE_OF)) {
		add(key, (value) => (known.includes(value) ? value : ""));
	}
	return query;
}

/** The page an old numbered link starts at; none for anything else. */
export const workshopPage = (
	page: string | string[] | undefined
): string | undefined =>
	typeof page === "string" && PAGE.test(page) && Number(page) <= PAGE_MAX
		? page
		: undefined;
