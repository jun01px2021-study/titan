import type { Metadata } from "next";

import { FORUM_FEEDS, feedHref, type NavFeed } from "@/config/forum-pages";
import { pageMetadata } from "@/lib/seo";

/** The metadata of one of the forum's own pages. */
export function feedMetadata(feed: NavFeed): Metadata {
	const { description, listed, title } = FORUM_FEEDS[feed];
	const metadata = pageMetadata({
		description,
		noindex: !listed,
		path: feedHref(feed),
		title,
	});
	return {
		...metadata,
		alternates: {
			...metadata.alternates,
			types: { "application/rss+xml": "/api/forum/rss" },
		},
	};
}
