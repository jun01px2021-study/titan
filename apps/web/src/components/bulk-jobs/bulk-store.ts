"use client";

/*
 * What this tab does with bulk jobs (#1721), kept outside React so any page
 * can use it while the host (bulk-jobs-host.tsx) shows it: which result
 * window is open, and which jobs the toast leaves out because the page is
 * showing them itself (the chest reel, the safe's dial).
 */
import type { BulkJob, BulkKind } from "@hype/contracts/bulk-jobs";
import { useSyncExternalStore } from "react";

export interface BulkStore {
	/** Job ids, or a whole kind while its answer is not on the page yet. */
	held: ReadonlySet<string>;
	/** The job whose result window is open. */
	resultId: string | null;
}

const EMPTY: BulkStore = { held: new Set(), resultId: null };
const listeners = new Set<() => void>();
let current = EMPTY;

function set(next: BulkStore) {
	current = next;
	for (const listener of listeners) {
		listener();
	}
}

/** Keeps a job (or every job of a kind) out of this tab's toast. */
export function holdBulkJob(id: BulkJob["id"] | BulkKind) {
	if (!current.held.has(id)) {
		set({ ...current, held: new Set(current.held).add(id) });
	}
}

/** The toast may offer it again. */
export function releaseBulkJob(id: BulkJob["id"] | BulkKind) {
	if (current.held.has(id)) {
		const held = new Set(current.held);
		held.delete(id);
		set({ ...current, held });
	}
}

/**
 * Opens a job's result window, from any page. Null: the request saved no job,
 * so there is nothing to show.
 */
export function openBulkResult(id: string | null) {
	if (id !== null) {
		set({ ...current, resultId: id });
	}
}

export const closeBulkResult = () => set({ ...current, resultId: null });

function subscribe(listener: () => void) {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

const read = () => current;
const readServer = () => EMPTY;

export const useBulkStore = (): BulkStore =>
	useSyncExternalStore(subscribe, read, readServer);
