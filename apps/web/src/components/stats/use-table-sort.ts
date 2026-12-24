"use client";

import { useListMemory } from "@hype/ui/hooks/use-list-memory";
import { defineList, word } from "@hype/ui/lib/list-memory";
import { useMemo } from "react";

/** A table's order: one of its columns, up or down. Null: as it came. */
export type SortState = { id: string; desc?: boolean } | null;

/** `score` for a column going up, `-score` for one going down. */
export const sortText = (sort: SortState): string =>
	sort ? `${sort.desc ? "-" : ""}${sort.id}` : "";

export function readSort(text: string): SortState {
	if (text === "") {
		return null;
	}
	return text.startsWith("-")
		? { desc: true, id: text.slice(1) }
		: { desc: false, id: text };
}

/**
 * The column a table is sorted by, kept for the next visit under the table's
 * `name` (#1623). A saved column the table no longer has gives its default.
 */
export function useTableSort(
	name: string,
	columns: readonly { id: string; sort?: unknown }[],
	defaultSort: SortState
) {
	const fallback = sortText(defaultSort);
	const list = useMemo(
		() =>
			defineList<{ sort: string }>(`table-${name}`, {
				sort: word(undefined, fallback),
			}),
		[name, fallback]
	);
	const { changed, pending, reset, set, values } = useListMemory(list);
	const kept = readSort(values.sort)?.id;
	const known =
		values.sort === fallback || columns.some((c) => c.id === kept && c.sort);
	const text = known ? values.sort : fallback;
	const sort = useMemo(() => readSort(text), [text]);
	return {
		changed: changed && known,
		pending,
		reset,
		sort,
		/** Sorts by a column, highest first; again, the other way round. */
		toggle: (id: string) =>
			set({
				sort: sortText({ desc: sort?.id === id ? !sort.desc : true, id }),
			}),
	};
}
