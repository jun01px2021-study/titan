/**
 * The Feed (#677): the website's own feed, composer and comments
 * (packages/site), drawn by the launcher and signed in as the launcher's
 * account. Every call goes through the launcher (site/platform.ts); likes,
 * comments and posts are that account's. A page of its own chunk: the editor
 * and the post cards load only when Feed opens.
 */
import { RestOffScreen } from "@hype/site/components/site/rest-off-screen";
import { ActivityFeed } from "@hype/site/components/social/feed";
import { QueryClientProvider } from "@tanstack/react-query";

import { PageBody, PageHeader } from "../components/page";
import { useConnection } from "../lib/connection";
import { siteQueries } from "../site/queries";
import "../site/site.css";

export function FeedPage() {
	// Out of reach, who is signed in is unknown to the feed: its composer would
	// ask a signed-in player to sign in.
	const online = useConnection().state === "online";

	return (
		<>
			<PageHeader title="Feed" />
			<PageBody className="site-feed">
				{/* The feed has its own inset (px-4): out by as much, so its tabs,
				    composer and posts start at the title's edge. */}
				<div className="-mx-4 -mt-6 max-w-4xl">
					<QueryClientProvider client={siteQueries}>
						<ActivityFeed showComposer={online} showScope />
						{/* Avatars move here as on the website (#1996). */}
						<RestOffScreen />
					</QueryClientProvider>
				</div>
			</PageBody>
		</>
	);
}
