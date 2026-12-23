// A small choice of the Randomize menus (#1660), kept in this browser and the
// same in every place that reads it.
"use client";

import { useCallback, useSyncExternalStore } from "react";

const PREFIX = "titan.randomize.";

const listeners = new Set<() => void>();
/** The choices of this visit, where the browser keeps nothing (private mode). */
const unsaved = new Map<string, string>();

function read(key: string): string {
	try {
		return unsaved.get(key) ?? window.localStorage.getItem(PREFIX + key) ?? "";
	} catch {
		return "";
	}
}

function write(key: string, value: string): void {
	try {
		if (value) {
			window.localStorage.setItem(PREFIX + key, value);
		} else {
			window.localStorage.removeItem(PREFIX + key);
		}
		unsaved.delete(key);
	} catch {
		unsaved.set(key, value);
	}
	for (const changed of listeners) {
		changed();
	}
}

function subscribe(changed: () => void) {
	listeners.add(changed);
	// Another tab changed it.
	window.addEventListener("storage", changed);
	return () => {
		listeners.delete(changed);
		window.removeEventListener("storage", changed);
	};
}

const emptyOnServer = () => "";

/** The kept text, "" for none, and how to change it. */
export function useKept(key: string): [string, (value: string) => void] {
	const value = useSyncExternalStore(subscribe, () => read(key), emptyOnServer);
	const set = useCallback((next: string) => write(key, next), [key]);
	return [value, set];
}

/** One of a fixed set; the first until another is picked. */
export function useKeptChoice<T extends string>(
	key: string,
	choices: readonly [T, ...T[]]
): [T, (value: T) => void] {
	const [value, set] = useKept(key);
	return [choices.find((choice) => choice === value) ?? choices[0], set];
}
