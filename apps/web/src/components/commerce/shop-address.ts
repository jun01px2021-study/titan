"use client";

// The shop and its address: every filter and the open item are written there,
// so a view can be shared and survives Back, Forward and a reload. An item
// opened here has a history entry of its own: Back closes it (#2219).
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { itemParam } from "@/components/items/share/shared-item";

import {
	favouritesParam,
	kindParam,
	lookParam,
	namesCategory,
	parseShopFilters,
	shopFiltersQuery,
} from "./shop-filters";
import { shopLink } from "./shop-link";
import type { ShopGridView } from "./shop-list-hooks";

/** The open item or site look; both null when no window is open. */
export interface ShopWindow {
	item: string | null;
	look: string | null;
}

const LEADING_QUESTION = /^\?/;

/** The key that marks the history entry of an item opened on this page. */
const MARK = "titanShopItem";

const ownerOf = (state: unknown): string | null =>
	typeof state === "object" && state !== null && MARK in state
		? String(state[MARK])
		: null;

const paramsOf = (search: string) =>
	Object.fromEntries(new URLSearchParams(search));

/** What an address of the shop shows. */
export function shopStateOf(search: string): {
	view: ShopGridView;
	window: ShopWindow;
} {
	const params = paramsOf(search);
	return {
		view: {
			...parseShopFilters(params),
			chosen: namesCategory(params),
			favourites: favouritesParam(params),
			kind: kindParam(params),
		},
		window: { item: itemParam(params), look: lookParam(params) },
	};
}

/**
 * How the address follows the view: an item opened now adds an entry, one
 * closed by its own button takes that entry out again, everything else
 * rewrites the entry on screen. An item a link opened has no entry to take
 * out: Back leads to where the link was.
 */
export function addressStep({
	marked,
	open,
	wasOpen,
}: {
	/** The entry on screen was added for an open item. */
	marked: boolean;
	open: boolean;
	wasOpen: boolean;
}): "back" | "push" | "replace" {
	if (open) {
		return marked || wasOpen ? "replace" : "push";
	}
	return marked ? "back" : "replace";
}

/** What this visit knows of the history entry on screen. */
interface Entry {
	/** Going back to the entry below; it takes a moment. */
	leaving: boolean;
	/** It was added for an open item. */
	marked: boolean;
	/** The name of this visit in the marks; empty before the first run. */
	own: string;
	wasOpen: boolean;
}

/** Writes the address `qs` of a view, with an item `open` or not. */
function writeAddress(now: Entry, path: string, qs: string, open: boolean) {
	const marked = ownerOf(window.history.state) === now.own;
	const step = addressStep({ marked, open, wasOpen: now.wasOpen });
	now.wasOpen = open;
	now.marked = marked || step === "push";
	const url = `${path}${qs ? `?${qs}` : ""}`;
	if (step === "push") {
		window.history.pushState({ [MARK]: now.own }, "", url);
	} else if (step === "back") {
		if (!now.leaving) {
			now.leaving = true;
			window.history.back();
		}
	} else if (qs !== window.location.search.replace(LEADING_QUESTION, "")) {
		window.history.replaceState(marked ? { [MARK]: now.own } : null, "", url);
	}
}

/**
 * Keeps the address and the view the same.
 *
 * The history API, not the router: the shop query already fetches the page,
 * and a router navigation would run the server page and its catalogue fetch
 * again on every filter change (profile-tabs.tsx does the same). Next's own
 * state is never passed on: with it Next takes the call for its own,
 * useSearchParams keeps the old address and the list memory saves nothing.
 *
 * After Back from another page Next shows the page it kept, which was made
 * for the address the player first came with: `onView` then gets the view of
 * the address on screen (#2215).
 */
export function useShopAddress({
	onAddress,
	onView,
	onWindow,
	view,
	window: { item, look },
}: {
	/** Hears what the address opens, so a refresh keeps this view. */
	onAddress: (link: string) => void;
	onView: (view: ShopGridView) => void;
	onWindow: (shown: ShopWindow) => void;
	view: ShopGridView;
	window: ShopWindow;
}) {
	const pathname = usePathname();
	const [returns, setReturns] = useState(0);
	const entry = useRef<Entry>({
		leaving: false,
		marked: false,
		own: "",
		wasOpen: false,
	});

	// biome-ignore lint/correctness/useExhaustiveDependencies: `returns` writes the entry below again after its item closed
	useEffect(() => {
		const now = entry.current;
		// While Back to another page loads, this one is still mounted.
		if (window.location.pathname !== pathname) {
			return;
		}
		const qs = shopFiltersQuery(view, look, view.kind, view.chosen, {
			favourites: view.favourites,
			item,
		});
		const link = shopLink(paramsOf(qs));
		const open = Boolean(item || look);
		if (now.own === "") {
			now.own = ownerOf(window.history.state) ?? String(Date.now());
			now.wasOpen = open;
			const asked = window.location.search;
			if (shopLink(paramsOf(asked)) !== link) {
				const found = shopStateOf(asked);
				now.wasOpen = Boolean(found.window.item || found.window.look);
				onView(found.view);
				onWindow(found.window);
				return;
			}
		}
		onAddress(link);
		writeAddress(now, pathname, qs, open);
	}, [view, item, look, pathname, onAddress, onView, onWindow, returns]);

	useEffect(() => {
		const onPop = () => {
			const now = entry.current;
			const { marked } = now;
			now.leaving = false;
			now.marked = false;
			if (window.location.pathname !== pathname) {
				return;
			}
			if (ownerOf(window.history.state) === now.own) {
				// Forward to an item.
				now.marked = true;
				now.wasOpen = true;
				onWindow(shopStateOf(window.location.search).window);
			} else if (marked) {
				now.wasOpen = false;
				onWindow({ item: null, look: null });
				setReturns((n) => n + 1);
			}
		};
		window.addEventListener("popstate", onPop);
		return () => window.removeEventListener("popstate", onPop);
	}, [pathname, onWindow]);
}
