"use client";

// The TF2 items a player marked as favourites in the item picker, and the ones
// picked last (#1910), by `itemKey`. Both stay in this browser.

import { useSyncExternalStore } from "react";

import type { PickMarks } from "./pool-filters";

const KEY = "titan:tf2-picker-marks";
const MAX_RECENT = 60;
const MAX_FAVOURITES = 500;
const NONE: PickMarks = { favourites: [], recent: [] };

const listeners = new Set<() => void>();
let cached: { marks: PickMarks; raw: string | null } = {
	marks: NONE,
	raw: null,
};

function readRaw(): string | null {
	try {
		return window.localStorage.getItem(KEY);
	} catch {
		return null;
	}
}

const texts = (value: unknown): string[] =>
	Array.isArray(value)
		? value.filter((entry): entry is string => typeof entry === "string")
		: [];

/** The stored marks; whatever else is stored counts as none. */
export function parseMarks(raw: string | null): PickMarks {
	try {
		const { favourites, recent } = JSON.parse(raw ?? "null") ?? {};
		return { favourites: texts(favourites), recent: texts(recent) };
	} catch {
		return NONE;
	}
}

function snapshot(): PickMarks {
	const raw = readRaw();
	if (raw !== cached.raw) {
		cached = { marks: parseMarks(raw), raw };
	}
	return cached.marks;
}

function write(marks: PickMarks): void {
	try {
		window.localStorage.setItem(KEY, JSON.stringify(marks));
	} catch {
		// Private windows and full storage keep nothing; the pick still works.
	}
	for (const listener of listeners) {
		listener();
	}
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	const onStorage = (event: StorageEvent) => {
		if (event.key === KEY) {
			listener();
		}
	};
	window.addEventListener("storage", onStorage);
	return () => {
		listeners.delete(listener);
		window.removeEventListener("storage", onStorage);
	};
}

/** The marks with an item as the one picked last. */
export const withRecent = (marks: PickMarks, key: string): PickMarks => ({
	...marks,
	recent: [key, ...marks.recent.filter((entry) => entry !== key)].slice(
		0,
		MAX_RECENT
	),
});

/** The marks with an item as a favourite, or without it. */
export const withFavourite = (
	marks: PickMarks,
	key: string,
	on: boolean
): PickMarks => {
	const others = marks.favourites.filter((entry) => entry !== key);
	return {
		...marks,
		favourites: on ? [key, ...others].slice(0, MAX_FAVOURITES) : others,
	};
};

export const rememberPick = (key: string): void =>
	write(withRecent(snapshot(), key));

export const setFavourite = (key: string, on: boolean): void =>
	write(withFavourite(snapshot(), key, on));

/** This browser's marks; none on the server. */
export const usePickMarks = (): PickMarks =>
	useSyncExternalStore(subscribe, snapshot, () => NONE);
