"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";

import { useStoredValue } from "@/hooks/use-stored-value";

import { useUrlFilters } from "./use-url-filters";

/** The saved choices, or null when there are none that can be read. */
function parse<K extends string>(
	stored: string,
	keys: readonly K[]
): Partial<Record<K, string>> | null {
	try {
		const value: unknown = JSON.parse(stored);
		if (!value || typeof value !== "object") {
			return null;
		}
		const out: Partial<Record<K, string>> = {};
		for (const key of keys) {
			const choice = (value as Record<string, unknown>)[key];
			if (typeof choice === "string") {
				out[key] = choice;
			}
		}
		return Object.keys(out).length > 0 ? out : null;
	} catch {
		return null;
	}
}

/**
 * `useUrlFilters` that remembers the filters named in `saved` in this
 * browser: opening the page without filters in the address brings back the
 * last ones. A link that has filters wins over them. Pass constants for
 * `defaults` and `saved`; leave the search text out of `saved`.
 */
export function useSavedUrlFilters<K extends string>(
	storageKey: string,
	defaults: Record<K, string>,
	saved: readonly K[]
): [Record<K, string>, (patch: Partial<Record<K, string>>) => void] {
	const [filters, setFilters] = useUrlFilters(defaults);
	const [stored, setStored] = useStoredValue(storageKey);
	const params = useSearchParams();
	/** Only the first view restores; after that the address is the truth. */
	const settled = useRef<boolean>(false);

	useEffect(() => {
		if (settled.current) {
			return;
		}
		if (Object.keys(defaults).some((key) => params.has(key))) {
			settled.current = true;
			return;
		}
		// Null in the first paint, like the server's HTML; the real value follows.
		const last = stored === null ? null : parse(stored, saved);
		if (last) {
			settled.current = true;
			setFilters(last);
		}
	}, [defaults, params, saved, setFilters, stored]);

	const change = useCallback(
		(patch: Partial<Record<K, string>>) => {
			settled.current = true;
			const next = { ...filters, ...patch };
			const keep = saved.filter(
				(key) => next[key] && next[key] !== defaults[key]
			);
			setStored(
				keep.length > 0
					? JSON.stringify(
							Object.fromEntries(keep.map((key) => [key, next[key]]))
						)
					: null
			);
			setFilters(patch);
		},
		[defaults, filters, saved, setFilters, setStored]
	);

	return [filters, change];
}
