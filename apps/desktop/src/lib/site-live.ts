// The launcher's one live stream for the parts drawn with the website's
// components (#2034): a hint reads their queries again, and while the stream
// is down they poll, both by the website's own rules. Behind TF2 a hint only
// marks them old and nothing polls (#1101); back in front all are read again.
import type { LiveHint } from "@hype/contracts/live";
import type { LiveStatus } from "@hype/contracts/live-connection";
import { setPollsResting } from "@hype/site/lib/calm-poll";
import { createLiveCacheSync } from "@hype/site/lib/live/cache-sync";
import { type LiveState, setLiveState } from "@hype/site/lib/live/status-store";
import { useEffect } from "react";

import { siteQueries } from "../site/queries";
import { activityNow, useActivity } from "./activity";

const sync = createLiveCacheSync(siteQueries, () => activityNow() !== "active");

export const siteHints = (hints: LiveHint[]) => sync.hints(hints);
export const siteResync = () => sync.resync();

/** What the website's queries know of the stream; a paused one gives nothing. */
export const siteLiveState = (status: LiveStatus): LiveState => ({
	scopes: ["public", "own"],
	status: status === "paused" ? "connecting" : status,
});

export function siteLiveStatus(status: LiveStatus) {
	const state = siteLiveState(status);
	setLiveState(state);
	sync.state(state);
}

/** Mount once at the app root. */
export function useSiteRest() {
	const resting = useActivity() !== "active";
	useEffect(() => {
		if (!resting) {
			return;
		}
		setPollsResting(true);
		return () => {
			setPollsResting(false);
			sync.resync();
		};
	}, [resting]);
}
