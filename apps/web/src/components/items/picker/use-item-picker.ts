"use client";

import { useListMemory } from "@hype/ui/hooks/use-list-memory";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";

import {
	EMPTY_QUERY,
	type PickerItem,
	type PickerQuery,
	type PickerSort,
	pickerOffer,
	pickerResults,
	usableQuery,
} from "./model";
import { pickerList } from "./picker-memory";

export type ItemPickerState<T extends PickerItem> = ReturnType<
	typeof useItemPicker<T>
>;

export interface ItemPickerOptions {
	defaultSort?: PickerSort;
	/**
	 * The feature searches on its server (a whole catalogue): the picker sends
	 * the search here, a moment after typing stops, and does not filter by
	 * name itself. Filters and sort still run over the items handed back.
	 */
	onSearch?: (search: string) => void;
	/**
	 * Keep the sort and filters in the browser under this name, one per page,
	 * so they are there on the next visit (#1623).
	 */
	remember?: string;
}

/** Wait after the last key before a server search. */
const SEARCH_WAIT_MS = 250;

/** Sends the search to the feature's server, a moment after the last key. */
function useServerSearch(
	onSearch: ItemPickerOptions["onSearch"],
	search: string
) {
	const remote = Boolean(onSearch);
	const send = useRef(onSearch);
	send.current = onSearch;
	useEffect(() => {
		if (!remote) {
			return;
		}
		const timer = setTimeout(
			() => send.current?.(search.trim()),
			SEARCH_WAIT_MS
		);
		return () => clearTimeout(timer);
	}, [remote, search]);
	return remote;
}

/** The query, kept for the next visit when the picker has a name for it. */
function usePickerQuery(remember?: string, defaultSort?: PickerSort) {
	const list = useMemo(
		() => pickerList(remember ?? "picker", defaultSort),
		[remember, defaultSort]
	);
	const memory = useListMemory(list);
	const [typed, setTyped] = useState<PickerQuery>(() => ({
		...EMPTY_QUERY,
		...list.defaults,
	}));
	return {
		changed: Boolean(remember) && memory.changed,
		pending: remember ? memory.pending : undefined,
		query: remember ? { ...typed, ...memory.values } : typed,
		restart: () => {
			setTyped({ ...EMPTY_QUERY, ...list.defaults });
			if (remember) {
				memory.reset();
			}
		},
		set: (patch: Partial<PickerQuery>) => {
			setTyped((now) => ({ ...now, ...patch }));
			if (remember) {
				const { pickedOnly: _picks, search: _search, ...kept } = patch;
				memory.set(kept);
			}
		},
	};
}

/**
 * Search, filter and sort state of one picker over `items`, and the items
 * to show. `picked` is the ids the feature has picked (the "Picked" filter).
 */
export function useItemPicker<T extends PickerItem>(
	items: readonly T[],
	picked: readonly string[],
	{ defaultSort, onSearch, remember }: ItemPickerOptions = {}
) {
	const asked = usePickerQuery(remember, defaultSort);
	const given = defaultSort === "given";
	const offer = useMemo(() => pickerOffer(items, given), [items, given]);
	const pickedSet = useMemo(() => new Set(picked), [picked]);
	const query = usableQuery(asked.query, offer, {
		kept: Boolean(remember),
		picks: pickedSet.size,
	});
	const { cls, paintedOnly, pickedOnly, quality, sort } = query;
	const { shinyOnly, tradableOnly, type, unusualOnly } = query;
	const remote = useServerSearch(onSearch, query.search);
	// Typing stays smooth on a big inventory: the list catches up.
	const typed = useDeferredValue(query.search);
	const search = remote ? "" : typed;
	const results = useMemo(
		() =>
			pickerResults(
				items,
				{
					cls,
					paintedOnly,
					pickedOnly,
					quality,
					search,
					shinyOnly,
					sort,
					tradableOnly,
					type,
					unusualOnly,
				},
				pickedSet
			),
		[
			items,
			cls,
			paintedOnly,
			pickedOnly,
			quality,
			search,
			shinyOnly,
			sort,
			tradableOnly,
			type,
			unusualOnly,
			pickedSet,
		]
	);
	const on = [query.search, type, quality, cls];
	const switches = [
		paintedOnly,
		pickedOnly,
		shinyOnly,
		tradableOnly,
		unusualOnly,
	];
	return {
		/** The kept choices are not the default ones. */
		changed: asked.changed,
		filtered: on.some(Boolean) || switches.some(Boolean),
		offer,
		/** For the element around a picker that keeps its choices. */
		pending: asked.pending,
		pickedSet,
		query,
		/** Clear the search and filters (the sort stays). */
		reset: () => asked.set({ ...EMPTY_QUERY, sort: query.sort }),
		/** The default sort and no filters: what a kept list starts from. */
		restart: asked.restart,
		results,
		set: asked.set,
		total: items.length,
	};
}
