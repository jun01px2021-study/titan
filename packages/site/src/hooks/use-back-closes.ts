"use client";

import { useEffect, useRef } from "react";

const has = (state: unknown, key: string) =>
	typeof state === "object" && state !== null && key in state;

/**
 * While `open`, Back closes the window instead of leaving the page (#1546):
 * the open window adds a history entry marked with `key`, one of its own.
 */
export function useBackCloses(open: boolean, close: () => void, key: string) {
	const closeRef = useRef(close);
	closeRef.current = close;
	useEffect(() => {
		if (!open) {
			return;
		}
		window.history.pushState({ [key]: true }, "");
		const onPop = () => {
			// Back out of a window above this one lands on this one's entry.
			if (!has(window.history.state, key)) {
				closeRef.current();
			}
		};
		window.addEventListener("popstate", onPop);
		return () => {
			window.removeEventListener("popstate", onPop);
			// Closed another way: take the entry out. A followed link has its own.
			if (has(window.history.state, key)) {
				window.history.back();
			}
		};
	}, [open, key]);
}
