// Forum search filters (#1234): the date presets and orders of the Search
// tab, kept in the address as `date=` and `sort=` (defaults left out).
import {
	FORUM_SEARCH_SORTS,
	type ForumSearchSort,
} from "@hype/contracts/forum";

export const SEARCH_SORT_LABELS: Record<ForumSearchSort, string> = {
	newest: "Newest",
	relevance: "Best match",
	replies: "Most replies",
};

export const SEARCH_DATES = [
	"any",
	"day",
	"week",
	"month",
	"year",
	"older",
] as const;
export type SearchDate = (typeof SEARCH_DATES)[number];

export const SEARCH_DATE_LABELS: Record<SearchDate, string> = {
	any: "Any time",
	day: "Past 24 hours",
	month: "Past month",
	older: "Over a year ago",
	week: "Past week",
	year: "Past year",
};

export interface SearchFilters {
	date: SearchDate;
	sort: ForumSearchSort;
}

const pick = <T extends string>(
	list: readonly T[],
	value: string,
	fallback: T
): T => ((list as readonly string[]).includes(value) ? (value as T) : fallback);

/** `date=` and `sort=` from the address; anything unknown is the default. */
export const parseSearchFilters = (
	date: string,
	sort: string
): SearchFilters => ({
	date: pick(SEARCH_DATES, date, "any"),
	sort: pick(FORUM_SEARCH_SORTS, sort, "relevance"),
});

const DAY_MS = 86_400_000;
const SINCE_DAYS: Record<Exclude<SearchDate, "any" | "older">, number> = {
	day: 1,
	month: 30,
	week: 7,
	year: 365,
};

/**
 * The API's `from` / `to` for a preset, as ISO times. Rounded down to the
 * hour so one search keeps the same bounds (and cache key) while it pages.
 */
export function searchDateBounds(
	date: SearchDate,
	now = Date.now()
): { from?: string; to?: string } {
	const hour = Math.floor(now / 3_600_000) * 3_600_000;
	if (date === "any") {
		return {};
	}
	if (date === "older") {
		return { to: new Date(hour - 365 * DAY_MS).toISOString() };
	}
	return { from: new Date(hour - SINCE_DAYS[date] * DAY_MS).toISOString() };
}

/** The search feed's extra API query: date bounds and a non-default order. */
export interface SearchQuery {
	from?: string;
	sort?: ForumSearchSort;
	to?: string;
}

export const searchQuery = (
	{ date, sort }: SearchFilters,
	now = Date.now()
): SearchQuery => ({
	...searchDateBounds(date, now),
	...(sort === "relevance" ? {} : { sort }),
});

/** The Search tab's address for a term, category and filters. */
export function searchHref(
	q: string,
	category: string | null,
	{ date, sort }: SearchFilters
): string {
	const base = category ? `/forum/category/${category}` : "/forum";
	const params = new URLSearchParams({ feed: "search", q });
	if (sort !== "relevance") {
		params.set("sort", sort);
	}
	if (date !== "any") {
		params.set("date", date);
	}
	return `${base}?${params.toString()}`;
}
