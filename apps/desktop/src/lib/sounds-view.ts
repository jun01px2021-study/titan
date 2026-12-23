// What the player picked on the Hit and kill sounds page. The list, its order
// and the listening volume are kept in this window's storage; the search only
// for as long as the app runs.
import { useSyncExternalStore } from "react";

import { KINDS, SORTS, type SoundKind, type SoundSort } from "./sounds";

const STORAGE_KEY = "sounds-view";
const VOLUME = 50;

export interface SoundsView {
	kind: SoundKind;
	query: string;
	sort: SoundSort;
	/** 0 to 100, for listening in the launcher only. */
	volume: number;
}

/** What was saved; anything it doesn't know goes back to the start. */
export function readView(saved: string | null): SoundsView {
	let was: Partial<Record<keyof SoundsView, unknown>> = {};
	try {
		was = JSON.parse(saved ?? "{}") ?? {};
	} catch {
		// Not ours, or cut off.
	}
	const { volume } = was;
	return {
		kind: KINDS.find((kind) => kind === was.kind) ?? "hit",
		query: "",
		sort: SORTS.find(({ value }) => value === was.sort)?.value ?? "popular",
		volume:
			typeof volume === "number" && volume >= 0 && volume <= 100
				? volume
				: VOLUME,
	};
}

function stored(): string | null {
	try {
		return localStorage.getItem(STORAGE_KEY);
	} catch {
		return null;
	}
}

let view = readView(stored());
const watchers = new Set<() => void>();

export const soundsView = () => view;

export function setSoundsView(patch: Partial<SoundsView>) {
	view = { ...view, ...patch };
	const { kind, sort, volume } = view;
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify({ kind, sort, volume }));
	} catch {
		// Not saved (storage unavailable); still applied.
	}
	for (const notify of watchers) {
		notify();
	}
}

const subscribe = (notify: () => void) => {
	watchers.add(notify);
	return () => {
		watchers.delete(notify);
	};
};

export const useSoundsView = () => useSyncExternalStore(subscribe, soundsView);
