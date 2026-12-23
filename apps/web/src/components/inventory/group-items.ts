// "Group same items" (#1624): one tile per item with how many you have. Kept
// in this browser, for every inventory you look at.
"use client";

import { useSyncExternalStore } from "react";

const KEY = "titan.inventory.group-items";

const listeners = new Set<() => void>();
/** The choice of this visit, where the browser keeps nothing (private mode). */
let unsaved: boolean | null = null;

export function readGroupItems(): boolean {
	try {
		return unsaved ?? window.localStorage.getItem(KEY) === "1";
	} catch {
		return false;
	}
}

export function writeGroupItems(on: boolean): void {
	try {
		if (on) {
			window.localStorage.setItem(KEY, "1");
		} else {
			window.localStorage.removeItem(KEY);
		}
		unsaved = null;
	} catch {
		unsaved = on;
	}
	for (const changed of listeners) {
		changed();
	}
}

function subscribe(changed: () => void) {
	listeners.add(changed);
	// Another tab switched it.
	window.addEventListener("storage", changed);
	return () => {
		listeners.delete(changed);
		window.removeEventListener("storage", changed);
	};
}

const offOnServer = () => false;

/** Off in the server's HTML, then as this browser has it. */
export const useGroupItems = (): boolean =>
	useSyncExternalStore(subscribe, readGroupItems, offOnServer);
