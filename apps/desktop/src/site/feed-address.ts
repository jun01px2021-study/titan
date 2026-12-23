// The home feed's tabs have pages of their own on the site (/feed/<tab>,
// #1637). The launcher has one window and one Feed page (`#feed`), so it keeps
// the tab in the window's query (`?tab=`) and reads it back as that page.
import { FEED_PATH } from "../lib/site-pages";

const TAB_PAGE = /^\/feed\/([a-z]+)/u;

/** The site's page the window's query stands for. */
export function feedPathOf(search: string): string {
	const tab = new URLSearchParams(search).get("tab");
	return tab ? `/feed/${tab}` : FEED_PATH;
}

/** The window's own address for a page of the feed. */
export function feedAddress(here: string, page: string): string {
	const url = new URL(here);
	const tab = TAB_PAGE.exec(page)?.[1];
	if (tab) {
		url.searchParams.set("tab", tab);
	} else {
		url.searchParams.delete("tab");
	}
	return `${url.pathname}${url.search}${url.hash}`;
}
