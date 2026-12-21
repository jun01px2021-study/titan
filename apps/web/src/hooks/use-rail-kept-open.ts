"use client";

import { useSyncExternalStore } from "react";

import { NAV_COOKIE_MAX_AGE, RAIL_OPEN_COOKIE } from "@/lib/nav-layout";

/**
 * "Keep sidebar open": the desktop rail stays wide instead of opening on
 * hover. A touch screen (an iPad) has no hover, so without it the rail stayed
 * an icon column whose page names never showed (#858). The choice is a cookie,
 * so the next page and the next visit start with the rail as the player left
 * it; the site layout reads it on the server. The switch sits with the display
 * settings of the account and Explore menus (#1218).
 */
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

function readKeptOpen(): boolean {
	return document.cookie
		.split(";")
		.some((part) => part.trim() === `${RAIL_OPEN_COOKIE}=1`);
}

export function setRailKeptOpen(next: boolean) {
	// biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is not in every supported browser yet.
	document.cookie = `${RAIL_OPEN_COOKIE}=${next ? "1" : ""}; path=/; max-age=${next ? NAV_COOKIE_MAX_AGE : 0}; samesite=lax`;
	for (const listener of listeners) {
		listener();
	}
}

/** Whether the rail is kept open; `serverValue` is the layout's cookie read. */
export function useRailKeptOpen(serverValue = false): boolean {
	return useSyncExternalStore(subscribe, readKeptOpen, () => serverValue);
}
