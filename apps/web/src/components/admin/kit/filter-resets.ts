"use client";

import { useSyncExternalStore } from "react";

// The lists on screen whose filters differ from their defaults. The hook that
// holds the filters is not a parent of the FilterBar, so they meet here.
const NONE: readonly (() => void)[] = [];
let resets = NONE;
const listeners = new Set<() => void>();

function change(next: readonly (() => void)[]) {
	resets = next;
	for (const listener of listeners) {
		listener();
	}
}

/** Offer a list's reset while something differs; returns the way back. */
export function offerReset(reset: () => void) {
	change([...resets, reset]);
	return () => change(resets.filter((one) => one !== reset));
}

const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
};

/** Every offered reset of the page; none in the server's HTML. */
export const useResets = () =>
	useSyncExternalStore(
		subscribe,
		() => resets,
		() => NONE
	);
