"use client";

// Where the Outpost is, kept in the page link next to the market's own
// `tab`: which list is open, which kind of items (#1356: titan trade posts
// live here too), the item search with its quality, unusual effect and side,
// or one TF2 trade.
//
//   /market?tab=tf2&item=team+captain&side=want
//   /market?tab=tf2&kind=tf2&itemQuality=unusual&itemEffect=13
//   /market?tab=tf2&kind=titan&show=mine
//   /market?tab=tf2&trade=<id>

import {
	LISTING_SIDES,
	type ListingSide,
	type Quality,
} from "@hype/contracts/tf2-trading";
import { useCallback, useEffect, useRef, useState } from "react";

import { qualityOf } from "./qualities";

export const OUTPOST_SHOWS = ["open", "bookmarks", "mine", "post"] as const;
export type OutpostShow = (typeof OUTPOST_SHOWS)[number];

/** Which items the lists show: both kinds (the default), titan or TF2. */
export const OUTPOST_KINDS = ["both", "titan", "tf2"] as const;
export type OutpostKind = (typeof OUTPOST_KINDS)[number];

/**
 * The titan board's own filters (posts-board), kept in the link while titan
 * items are shown and dropped when the kind changes. Its `item` (one item on
 * either side, from an item page) shares the search's key, which a kind
 * change clears.
 */
const BOARD_KEYS = [
	"q",
	"quality",
	"sort",
	"fulfil",
	"itemName",
	"has",
	"hasName",
	"wants",
	"wantsName",
	"user",
	"userName",
] as const;

export interface OutpostAddress {
	/** The unusual effect TF2 trades are searched for, by id; null for any. */
	effect: number | null;
	/** Words of an item name the lists are searched for. */
	item: string;
	kind: OutpostKind;
	/** The quality TF2 trades are searched for; empty for any. */
	quality: Quality | "";
	show: OutpostShow;
	/** The side of a trade the search looks at; any by default. */
	side: ListingSide;
	/** One trade on its own, by id; empty for the lists. */
	trade: string;
}

const KEYS = [
	"show",
	"kind",
	"item",
	"itemQuality",
	"itemEffect",
	"side",
	"trade",
] as const;
const TRADE_ID = /^[a-f\d]{24}$/i;
const EFFECT_ID = /^[1-9]\d{0,5}$/;
/** The longest item search the board takes. */
export const MAX_ITEM_SEARCH = 60;

/** The filters only TF2 trades have, unset. */
export const ANY_LOOK = { effect: null, quality: "" } as const;

export const OUTPOST_HOME: OutpostAddress = {
	...ANY_LOOK,
	item: "",
	kind: "both",
	show: "open",
	side: "any",
	trade: "",
};

export function readOutpost(search: string): OutpostAddress {
	const query = new URLSearchParams(search);
	const show = query.get("show") ?? "";
	const kind = query.get("kind") ?? "";
	const side = query.get("side") ?? "";
	const trade = query.get("trade") ?? "";
	const effect = query.get("itemEffect") ?? "";
	return {
		effect: EFFECT_ID.test(effect) ? Number(effect) : null,
		item: (query.get("item") ?? "").slice(0, MAX_ITEM_SEARCH),
		kind: OUTPOST_KINDS.find((known) => known === kind) ?? "both",
		quality: qualityOf(query.get("itemQuality")),
		show: OUTPOST_SHOWS.find((known) => known === show) ?? "open",
		side: LISTING_SIDES.find((known) => known === side) ?? "any",
		trade: TRADE_ID.test(trade) ? trade : "",
	};
}

/** The query string of an address; what `search` holds beside it stays. */
export function writeOutpost(address: OutpostAddress, search = ""): string {
	const query = new URLSearchParams(search);
	for (const key of KEYS) {
		query.delete(key);
	}
	if (address.kind !== "titan" || address.trade) {
		for (const key of BOARD_KEYS) {
			query.delete(key);
		}
	}
	if (address.trade) {
		query.set("trade", address.trade);
		return query.toString();
	}
	if (address.kind !== "both") {
		query.set("kind", address.kind);
	}
	if (address.show !== "open") {
		query.set("show", address.show);
	}
	if (address.item) {
		query.set("item", address.item);
	}
	if (address.quality) {
		query.set("itemQuality", address.quality);
	}
	if (address.effect !== null) {
		query.set("itemEffect", String(address.effect));
	}
	if (address.side !== "any") {
		query.set("side", address.side);
	}
	return query.toString();
}

/** The link of one trade, for sharing and for the sign-in round trip. */
export function tradeHref(id: string): string {
	return `/market?tab=tf2&trade=${id}`;
}

export type GoTo = (
	patch: Partial<OutpostAddress>,
	mode?: "push" | "replace"
) => void;

/**
 * The Outpost's address as state. A change is written with the History API
 * (`replace` while typing, `push` for a step worth going back over). The
 * market page rewrites the link when its own tab changes, so the address is
 * read again after every render and on Back and Forward.
 */
export function useOutpostAddress(): [OutpostAddress, GoTo] {
	const [address, setAddress] = useState(() =>
		readOutpost(window.location.search)
	);
	const seen = useRef(window.location.search);

	useEffect(() => {
		const adopt = () => {
			if (window.location.search !== seen.current) {
				seen.current = window.location.search;
				setAddress(readOutpost(window.location.search));
			}
		};
		adopt();
		window.addEventListener("popstate", adopt);
		return () => window.removeEventListener("popstate", adopt);
	});

	const goTo = useCallback<GoTo>((patch, mode = "push") => {
		const next = { ...readOutpost(window.location.search), ...patch };
		const query = writeOutpost(next, window.location.search);
		const url = `${window.location.pathname}?${query}`;
		if (mode === "push") {
			window.history.pushState(null, "", url);
		} else {
			window.history.replaceState(null, "", url);
		}
		seen.current = window.location.search;
		setAddress(next);
	}, []);

	return [address, goTo];
}
