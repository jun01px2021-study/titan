"use client";

// The console search's recent searches, kept in this browser only.
import { useCallback, useSyncExternalStore } from "react";

import { pushRecent } from "./admin-search-match";

const KEY = "titan.admin-search.recent";
const MAX = 6;
const EMPTY: string[] = [];

const listeners = new Set<() => void>();
let cache: { raw: string | null; list: string[] } = { list: EMPTY, raw: null };

function read(): string[] {
	let raw: string | null = null;
	try {
		raw = window.localStorage.getItem(KEY);
	} catch {
		return EMPTY;
	}
	if (raw === cache.raw) {
		return cache.list;
	}
	let list: string[] = EMPTY;
	try {
		const parsed: unknown = raw ? JSON.parse(raw) : [];
		list = Array.isArray(parsed)
			? parsed.filter((q): q is string => typeof q === "string").slice(0, MAX)
			: EMPTY;
	} catch {
		list = EMPTY;
	}
	cache = { list, raw };
	return list;
}

function write(list: string[]) {
	try {
		if (list.length === 0) {
			window.localStorage.removeItem(KEY);
		} else {
			window.localStorage.setItem(KEY, JSON.stringify(list));
		}
	} catch {
		// Private mode or a full store: recents just are not kept.
	}
	for (const listener of listeners) {
		listener();
	}
}

const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
};

/** Recent searches, newest first, with `remember` and `clear`. */
export function useRecentSearches() {
	const recent = useSyncExternalStore(subscribe, read, () => EMPTY);
	const remember = useCallback(
		(query: string) => write(pushRecent(read(), query, MAX)),
		[]
	);
	const clear = useCallback(() => write([]), []);
	return { clear, recent, remember };
}
