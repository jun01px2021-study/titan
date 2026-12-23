"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { isFeedTab, tabAt } from "@/components/social/feed-tabs";
import { FEED_PAGES } from "@/config/feed-pages";

/**
 * The browser tab's title while the feed switches its tabs in place. `first`
 * is the whole title of the feed's own page (`/` or `/activity`). Under a post
 * opened over the feed the address is the post's, and so is the title.
 */
export function FeedTitle({ first }: { first: string }) {
	const pathname = usePathname();
	useEffect(() => {
		const tab = tabAt(pathname);
		if (isFeedTab(tab)) {
			document.title = `${FEED_PAGES[tab].title} · titan.tf`;
		} else if (pathname === "/" || pathname === "/activity") {
			document.title = first;
		}
	}, [first, pathname]);
	return null;
}
