"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useSyncExternalStore } from "react";

// The open address's query for the sidebar, whose rows may be filtered lists
// (`/inventory?category=Chest`). `useSearchParams()` in the sidebar itself would
// drop every static page's menu out of the server's HTML, so one empty
// component reads it and the rows follow after the page has loaded.

let query = "";
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
};

function Watch() {
	const search = useSearchParams().toString();
	useEffect(() => {
		query = search;
		for (const listener of listeners) {
			listener();
		}
	}, [search]);
	return null;
}

/** Keeps `useOpenQuery` up to date; draws nothing. */
export function OpenQueryWatch() {
	return (
		<Suspense fallback={null}>
			<Watch />
		</Suspense>
	);
}

/** The open address's query without its `?` ("" until the page has loaded). */
export const useOpenQuery = (): string =>
	useSyncExternalStore(
		subscribe,
		() => query,
		() => ""
	);
