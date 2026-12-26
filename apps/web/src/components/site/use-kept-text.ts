"use client";

import { useCallback, useLayoutEffect, useState } from "react";

import { cameBack } from "./use-list-restore";

/*
 * What was typed in the search field of a list is there again after Back,
 * Forward and a reload (#2136), like the list's spot (use-list-restore.ts). A
 * plain link to the page starts with an empty field. It is kept for this tab
 * only, and never saved for the next visit.
 */

const STORE_PREFIX = "titan:typed:";

/** Set once such a list has left the screen: a reload is over by then. */
let moved = false;

/** True on the page the tab itself loaded again, and not on a later one. */
function loadedAgain(): boolean {
	const nav = performance.getEntriesByType("navigation")[0] as
		| PerformanceNavigationTiming
		| undefined;
	return (
		!moved &&
		(nav?.type === "reload" || nav?.type === "back_forward") &&
		new URL(nav.name).pathname === window.location.pathname
	);
}

const storeKey = (id: string) =>
	`${STORE_PREFIX}${window.location.pathname}#${id}`;

/** A search field's text; `id` tells two fields on one page apart. */
export function useKeptText(id: string): [string, (text: string) => void] {
	const [text, setText] = useState("");

	// Before the first paint, so the whole list does not flash by.
	useLayoutEffect(() => {
		if (loadedAgain() || cameBack()) {
			try {
				setText(window.sessionStorage.getItem(storeKey(id)) ?? "");
			} catch {
				// Storage is blocked: the field starts empty.
			}
		}
		return () => {
			moved = true;
		};
	}, [id]);

	const change = useCallback(
		(next: string) => {
			setText(next);
			try {
				window.sessionStorage.setItem(storeKey(id), next);
			} catch {
				// Storage is blocked or full: the text holds for this visit.
			}
		},
		[id]
	);
	return [text, change];
}
