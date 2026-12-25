"use client";

import { useSyncExternalStore } from "react";

/**
 * "Skip the roll" is for players who open many chests or eggs (#1997): the
 * result shows at once, without the reel or the hatching. This is the browser's copy, "1" or "0", unset when
 * nobody chose; a signed-in player's choice is on the account too
 * (lib/site-choices.ts, #668).
 */
const KEY = "titan.chests.skip-roll";
const SAVED: Readonly<Record<string, boolean>> = { "0": false, "1": true };

const listeners = new Set<() => void>();
/** The choice for this page when storage is blocked (private mode). */
let memory: boolean | null = null;

/** What this browser was told, or null when nobody chose. */
export function readSkipRollChoice(): boolean | null {
	try {
		return SAVED[window.localStorage.getItem(KEY) ?? ""] ?? memory;
	} catch {
		return memory;
	}
}

/** Keeps the choice in this browser; null forgets it. */
export function writeSkipRollChoice(skip: boolean | null): void {
	memory = null;
	try {
		if (skip === null) {
			window.localStorage.removeItem(KEY);
		} else {
			window.localStorage.setItem(KEY, skip ? "1" : "0");
		}
	} catch {
		// Not saved; the choice still holds for this visit.
		memory = skip;
	}
	for (const listener of listeners) {
		listener();
	}
}

function subscribe(listener: () => void) {
	listeners.add(listener);
	const onStorage = (event: StorageEvent) => {
		if (event.key === null || event.key === KEY) {
			listener();
		}
	};
	window.addEventListener("storage", onStorage);
	return () => {
		listeners.delete(listener);
		window.removeEventListener("storage", onStorage);
	};
}

const readSkipRoll = () => readSkipRollChoice() ?? false;
const serverSkipRoll = () => false;

/** Whether chests and eggs open without their animation, live. */
export const useSkipRoll = (): boolean =>
	useSyncExternalStore(subscribe, readSkipRoll, serverSkipRoll);
