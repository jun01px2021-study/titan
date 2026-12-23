// What the player picked on the Mods page. The category, the order and the
// view (grid, list, compact) are kept in this window's storage; the search only
// for as long as the app runs, so it is there after a mod's page.
import { useSyncExternalStore } from "react";

import { type ModSort, SORTS } from "./gamebanana";
import type { ViewMode } from "./view-mode";

const STORAGE_KEY = "mods-view";
const VIEWS: readonly ViewMode[] = ["grid", "list", "compact"];

export interface ModsView {
	/** Null: every category. */
	category: number | null;
	query: string;
	sort: ModSort;
	view: ViewMode;
}

/** What was saved; anything it doesn't know goes back to the start. */
export function readView(saved: string | null): ModsView {
	let was: Partial<Record<keyof ModsView, unknown>> = {};
	try {
		was = JSON.parse(saved ?? "{}") ?? {};
	} catch {
		// Not ours, or cut off.
	}
	const { category } = was;
	return {
		category:
			typeof category === "number" &&
			Number.isSafeInteger(category) &&
			category > 0
				? category
				: null,
		query: "",
		sort: SORTS.find(({ value }) => value === was.sort)?.value ?? "popular",
		view: VIEWS.find((view) => view === was.view) ?? "grid",
	};
}

function stored(): string | null {
	try {
		return localStorage.getItem(STORAGE_KEY);
	} catch {
		return null;
	}
}

let current = readView(stored());
const watchers = new Set<() => void>();

export const modsView = () => current;

export function setModsView(patch: Partial<ModsView>) {
	current = { ...current, ...patch };
	const { category, sort, view } = current;
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify({ category, sort, view }));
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

export const useModsView = () => useSyncExternalStore(subscribe, modsView);
