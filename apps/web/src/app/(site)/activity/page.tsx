import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ActivityFeed } from "@/components/social/feed";
import { feedTab } from "@/components/social/feed-tabs";
import { Timeline } from "@/components/social/timeline";
import { pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

export const metadata: Metadata = pageMetadata({
	description: "Posts, events and announcements from the community.",
	path: "/activity",
	title: "Home",
});

/**
 * The feed is Home. Signed in, `/` already shows it, so this sends you there.
 * (with the same tab). Signed out, `/` is the landing page, so the feed stays reachable here (the
 * landing's "See what people post" link, old /posts links, the RSS page).
 */
export default async function ActivityPage({
	searchParams,
}: {
	searchParams: Promise<{ tab?: string | string[] }>;
}) {
	const { tab: asked } = await searchParams;
	if (await getMe()) {
		const tab = feedTab(asked, { guild: undefined, signedIn: true });
		redirect(tab === asked ? `/?tab=${tab}` : "/");
	}
	return <Timeline Feed={ActivityFeed} tab={asked} variant="activity" />;
}
