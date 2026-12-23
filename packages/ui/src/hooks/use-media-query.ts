import { useCallback, useSyncExternalStore } from "react";

import { PHONE_QUERY } from "../lib/phone";

/**
 * Whether a media query matches, read at once in the browser (false on the
 * server), so what mounts on a press opens in the right shape.
 */
export function useMediaQuery(query: string): boolean {
	const subscribe = useCallback(
		(onChange: () => void) => {
			const list = window.matchMedia(query);
			list.addEventListener("change", onChange);
			return () => list.removeEventListener("change", onChange);
		},
		[query]
	);
	return useSyncExternalStore(
		subscribe,
		() => window.matchMedia(query).matches,
		() => false
	);
}

/** The phone layout shows: menus and lists open as a drawer. */
export const usePhone = () => useMediaQuery(PHONE_QUERY);
