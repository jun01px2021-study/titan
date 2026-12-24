"use client";

import {
	GALLERY_MY_SUBMISSIONS_HREF,
	GALLERY_SUBMIT_HREF,
} from "@hype/contracts/gallery-submissions";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";

const hashOf = (href: string) => href.slice(href.indexOf("#"));

/** The two panels of the wall and of a map, by the hash that opens them. */
export const SUBMIT_HASH = hashOf(GALLERY_SUBMIT_HREF);
export const MINE_HASH = hashOf(GALLERY_MY_SUBMISSIONS_HREF);

/** Steam sign-in drops a hash, so it comes back with this in the query. */
const AFTER_SIGN_IN = "panel";
export const signInReturn = (hash: string, path = "/weare") =>
	`${path}?${AFTER_SIGN_IN}=${hash.slice(1)}`;

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
	listeners.add(listener);
	window.addEventListener("hashchange", listener);
	window.addEventListener("popstate", listener);
	return () => {
		listeners.delete(listener);
		window.removeEventListener("hashchange", listener);
		window.removeEventListener("popstate", listener);
	};
}

function tell() {
	for (const listener of listeners) {
		listener();
	}
}

/**
 * The address's hash as state: a panel opened from a button, from a link in a
 * notification or from the launcher is the same thing, and Back closes it.
 */
export function usePageHash() {
	// A link to `#…` on the page itself raises no event; it does give new search
	// params, so this component looks at the hash again.
	const search = useSearchParams();
	const hash = useSyncExternalStore(
		subscribe,
		() => window.location.hash,
		() => ""
	);
	/** This page put the open panel in the history, so Back takes it out. */
	const pushed = useRef<boolean>(false);

	const open = useCallback((next: string) => {
		const url = new URL(window.location.href);
		const replace = url.hash !== "";
		url.hash = next;
		if (replace) {
			window.history.replaceState(null, "", url);
		} else {
			window.history.pushState(null, "", url);
			pushed.current = true;
		}
		tell();
	}, []);

	const close = useCallback(() => {
		if (pushed.current) {
			pushed.current = false;
			window.history.back();
			return;
		}
		const url = new URL(window.location.href);
		url.hash = "";
		window.history.replaceState(null, "", url.pathname + url.search);
		tell();
	}, []);

	const panel = search.get(AFTER_SIGN_IN);
	useEffect(() => {
		if (!panel) {
			return;
		}
		const url = new URL(window.location.href);
		url.searchParams.delete(AFTER_SIGN_IN);
		url.hash = panel;
		window.history.replaceState(null, "", url);
		tell();
	}, [panel]);

	return { close, hash, open };
}
