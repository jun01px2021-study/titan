"use client";

import { type QueryKey, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import type { ProfileTab } from "@/config/profile-pages";

/**
 * The name of each tab's list in its query key, `["social", <name>, steamId]`.
 * Achievements and Statistics come with the page and have none.
 */
const TAB_LIST: Partial<Record<ProfileTab, string>> = {
	activity: "feed",
	analysis: "profile-analysis",
	chat: "profile-chat",
	comments: "wall",
	forum: "profile-threads",
	replies: "profile-replies",
	runs: "profile-runs",
	sessions: "profile-sessions",
	trades: "profile-trades",
};

/**
 * The Outpost's own lists in the Trades tab. Their keys come with that tab's
 * chunk, which has loaded by the time it can be pressed again.
 */
async function outpostKeys(steamId: string): Promise<QueryKey[]> {
	const [{ TRADES_KEY }, { POSTS_KEY }] = await Promise.all([
		import("@/components/tf2/outpost/use-trades"),
		import("@/components/market/posts/types"),
	]);
	return [
		[...TRADES_KEY, "owner"],
		[...POSTS_KEY, "profile", steamId],
	];
}

/**
 * Loads the open tab of a profile again (#1638): its tab pressed once more,
 * or the page pulled down on a phone. Only what is on screen is read; what
 * was there stays until the answer is in.
 */
export function useTabRefresh(steamId: string, tab: ProfileTab) {
	const queryClient = useQueryClient();
	const [refreshing, setRefreshing] = useState(false);
	const list = TAB_LIST[tab];

	const reload = async () => {
		if (!list) {
			return;
		}
		const keys: QueryKey[] = [["social", list, steamId]];
		if (tab === "trades") {
			keys.push(...(await outpostKeys(steamId)));
		}
		await Promise.all(
			keys.map((queryKey) =>
				queryClient.refetchQueries({ queryKey, type: "active" })
			)
		);
	};

	const press = () => {
		if (refreshing || !list) {
			return;
		}
		setRefreshing(true);
		reload().finally(() => setRefreshing(false));
	};

	return { press, refreshing, reload };
}
