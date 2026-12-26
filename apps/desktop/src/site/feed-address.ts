// The home feed's tabs have pages of their own on the site (/feed/<tab>,
// #1637). The launcher has one window and one Feed page (`#feed`), so it keeps
// the tab in the window's query (`?tab=`) and reads it back as that page. The
// filter of a feed address (#1707) goes along; the rest of the query is the
// window's own.
import { FEED_CHOICE_PARAMS } from "@hype/contracts/feed-kinds";

import { FEED_PATH } from "../lib/site-pages";

const TAB_PAGE = /^\/feed\/([a-z]+)/u;

/** The site's page the window's query stands for. */
export function feedPathOf(search: string): string {
	const tab = new URLSearchParams(search).get("tab");
	return tab ? `/feed/${tab}` : FEED_PATH;
}

/** The tab a page of the feed is; null for the feed's own page. */
export const feedTabOf = (page: string): string | null =>
	TAB_PAGE.exec(page)?.[1] ?? null;

/**
 * Where the window starts to show the tab the feed was left on. Null: no tab
 * was kept, or the address names one itself.
 */
export function feedStart(here: string, tab: string | null): string | null {
	const kept = tab === null ? null : feedTabOf(`/feed/${tab}`);
	return kept === null || new URL(here).searchParams.has("tab")
		? null
		: feedAddress(here, `/feed/${kept}`);
}

/** The window's own address for a page of the feed. */
export function feedAddress(here: string, page: string): string {
	const url = new URL(here);
	const tab = feedTabOf(page);
	if (tab) {
		url.searchParams.set("tab", tab);
	} else {
		url.searchParams.delete("tab");
	}
	const asked = new URL(page, url).searchParams;
	for (const name of FEED_CHOICE_PARAMS) {
		const value = asked.get(name);
		if (value === null) {
			url.searchParams.delete(name);
		} else {
			url.searchParams.set(name, value);
		}
	}
	return `${url.pathname}${url.search}${url.hash}`;
}
