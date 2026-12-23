"use client";

// The event message a player closed (#1667): its id, in localStorage (and in
// memory where storage is blocked, so it stays closed for this visit).
import { useSyncExternalStore } from "react";

const KEY = "titan.contracts.event-closed";
const listeners = new Set<() => void>();
let memory: string | null = null;

function subscribe(listener: () => void) {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

function read(): string {
	if (memory !== null) {
		return memory;
	}
	try {
		return window.localStorage.getItem(KEY) ?? "";
	} catch {
		return "";
	}
}

const none = () => "";

export function closeEvent(id: string) {
	memory = id;
	try {
		window.localStorage.setItem(KEY, id);
	} catch {
		// Storage is blocked: closed for this visit only.
	}
	for (const listener of listeners) {
		listener();
	}
}

/** Whether the player closed the message of this event. */
export const useEventClosed = (id: string): boolean =>
	useSyncExternalStore(subscribe, read, none) === id;
