// titan.tf's search inside the launcher (#819): the same results as on the
// website, from the sidebar's Search row or Ctrl K / ⌘K on any page.
import { useEffect } from "react";

import { ariaKeys, keysLabel, type MenuKeys, matchesKeys } from "./menu-keys";
import { IS_MAC } from "./menu-target";
import { openSitePage } from "./site-pages";

const SEARCH_PATH = "/search";
const SEARCH_PLACE = `site${SEARCH_PATH}`;

const KEYS: MenuKeys = { ctrl: true, key: "K" };

/** The shortcut as it is shown and as a screen reader is told. */
export const SEARCH_KEYS = {
	aria: ariaKeys(KEYS, IS_MAC),
	label: keysLabel(KEYS, IS_MAC),
} as const;

export const isSearch = (current: string) =>
	current === SEARCH_PLACE || current.startsWith(`${SEARCH_PLACE}?`);

export const openSearch = () => openSitePage(SEARCH_PATH);

/** Ctrl K / ⌘K opens the search. On a titan.tf page the site answers it. */
export function useSearchKey(enabled: boolean) {
	useEffect(() => {
		if (!enabled) {
			return;
		}
		const onKey = (event: KeyboardEvent) => {
			if (matchesKeys(KEYS, event, IS_MAC)) {
				event.preventDefault();
				openSearch();
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [enabled]);
}
