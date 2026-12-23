import { RedPacketSlot } from "@/components/lunar-new-year/red-packet-slot";
import type { FeedTab } from "@/components/social/feed-tabs";
import { TitanBirthdaySlot } from "@/components/titan-birthday/titan-birthday-slot";

import { ActivityFeedChunk } from "./feed-chunk";
import { Timeline } from "./timeline";

/** Home of a signed-in player, open on one tab of the feed (`/`, `/feed/<tab>`). */
export function HomeTimeline({ now, tab }: { now: number; tab: FeedTab }) {
	return (
		<>
			<TitanBirthdaySlot now={now} signedIn />
			<RedPacketSlot now={now} signedIn />
			<Timeline Feed={ActivityFeedChunk} tab={tab} variant="home" />
		</>
	);
}
