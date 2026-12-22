// The search, filter and sort of the staff lists that are loaded whole
// (unit-tested in list-tools-rows.test.ts); useListTools keeps the choices in
// the address.
import { filterByWords } from "@hype/contracts/search-words";

/** One choice of the sort menu; the first of a list is its default. */
export interface ListSort<T> {
	/** Left out for the order the server sends. */
	compare?: (a: T, b: T) => number;
	label: string;
	value: string;
}

/** One filter chip, shown with how many rows it holds. */
export interface ListFilter<T> {
	label: string;
	match: (row: T) => boolean;
	value: string;
}

/** The chip that filters nothing. */
export const ALL = "all";

export interface ListChoice {
	/** Searched text: a row must hold every word. */
	q: string;
	/** A filter's value, or `ALL`. */
	show: string;
	sort: string;
}

/** The rows that pass the search and the filter, in the chosen order. */
export function applyListTools<T>(
	rows: readonly T[],
	{ q, show, sort }: ListChoice,
	{
		filters,
		sorts,
		textOf,
	}: {
		filters: readonly ListFilter<T>[];
		sorts: readonly ListSort<T>[];
		textOf: (row: T) => string;
	}
): T[] {
	const filter = filters.find((f) => f.value === show);
	const found = filterByWords(rows, q, textOf).filter(
		(row) => filter?.match(row) ?? true
	);
	const compare = (sorts.find((s) => s.value === sort) ?? sorts[0])?.compare;
	return compare ? found.sort(compare) : found;
}

/** Newest first; rows without a time come last. */
export const byNewest = (
	a: string | null | undefined,
	b: string | null | undefined
): number => (b ? Date.parse(b) : 0) - (a ? Date.parse(a) : 0);
