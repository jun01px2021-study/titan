"use client";

import { useState, useSyncExternalStore } from "react";

import { LIST_MEMORY_ATTRIBUTE, type ListMemory } from "../lib/list-memory";

const never = () => () => undefined;

/** False in the server's HTML and while React takes it over, then true. */
const useInBrowser = () =>
	useSyncExternalStore(
		never,
		() => true,
		() => false
	);

/**
 * A list's sort, grouping, filters and view switches, as the viewer left them
 * (lib/list-memory.ts). `params` is the address the page opened with, when
 * the list has links: what a link asks for wins for this visit and is not
 * saved. Only what the viewer changes here is.
 *
 * Spread `pending` on the element around the list, so its default view does
 * not flash by, and show `ListReset` (components/list-reset.tsx) while
 * `changed` is true.
 */
export function useListMemory<T extends object>(
	list: ListMemory<T>,
	params?: Pick<URLSearchParams, "get"> | null
) {
	const inBrowser = useInBrowser();
	const [link] = useState(() => (params ? list.fromLink(params) : null));
	const [saved, setSaved] = useState<Partial<T> | null>(null);
	const [edits, setEdits] = useState<Partial<T>>({});
	// Read once, in the first render that has a storage.
	let start = link ?? saved;
	if (!start && inBrowser) {
		start = list.read();
		setSaved(start);
	}
	const values: T = { ...list.defaults, ...start, ...edits };

	return {
		/** True when any choice differs from the default. */
		changed: !list.isDefault(values),
		pending: {
			[LIST_MEMORY_ATTRIBUTE]: inBrowser || link ? undefined : list.key,
		},
		reset: () => {
			setEdits(list.defaults);
			list.reset();
		},
		set: (change: Partial<T>) => {
			setEdits((now) => ({ ...now, ...change }));
			list.save(change);
		},
		values,
	};
}
