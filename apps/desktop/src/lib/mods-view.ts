// What the player searched and picked on the Mods page. Kept for as long as
// the app runs, so it is all there after a mod's page or another one.
import { useSyncExternalStore } from "react";

import type { ModSort } from "./gamebanana";

export interface ModsView {
	/** Null: every category. */
	category: number | null;
	query: string;
	sort: ModSort;
}

let view: ModsView = { category: null, query: "", sort: "popular" };
const watchers = new Set<() => void>();

export const modsView = () => view;

export function setModsView(patch: Partial<ModsView>) {
	view = { ...view, ...patch };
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
