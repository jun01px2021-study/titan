"use client";

import { useSyncExternalStore } from "react";

import type { PaneWidthCookie } from "@/lib/pane-width-cookie";

/**
 * A pane's width as the player dragged it (null: the page's own width), kept
 * in its cookie: the page reads it on the server, and everything on the page
 * that uses it follows a new one at once.
 */
export function paneWidthStore(cookie: PaneWidthCookie) {
	const listeners = new Set<() => void>();
	const subscribe = (listener: () => void) => {
		listeners.add(listener);
		return () => {
			listeners.delete(listener);
		};
	};
	const read = () => cookie.widthIn(document.cookie);
	return {
		set: (width: number | null) => {
			// biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is not in every supported browser yet.
			document.cookie = cookie.write(width);
			for (const listener of listeners) {
				listener();
			}
		},
		/** The saved width; `serverValue` is the page's cookie read. */
		useWidth: (serverValue: number | null): number | null =>
			useSyncExternalStore(subscribe, read, () => serverValue),
	};
}
