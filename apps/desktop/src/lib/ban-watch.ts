// Follows the account's ban (#835): read again when titan.tf refuses a
// request with BANNED, and every 30 s while banned, so that the launcher is
// back by itself once the ban is lifted or over.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import { pollEvery, useActivity } from "./activity";
import { type AccountBan, banOf, onBanned } from "./ban";
import { keys } from "./keys";
import { liveConnection } from "./live";
import { call } from "./tauri";

const RECHECK_MS = 30_000;
const QUIET_RECHECK_MS = 5 * 60_000;

/** Mount once at the app root: the ban of the signed-in account, or null. */
export function useBanWatch(): AccountBan | null {
	const client = useQueryClient();
	const activity = useActivity();
	const recheck = pollEvery(activity, RECHECK_MS, QUIET_RECHECK_MS);
	const { data } = useQuery({
		queryFn: () => call("get_account"),
		queryKey: keys.account,
		refetchInterval: (query) => (banOf(query.state.data) ? recheck : false),
	});
	const ban = banOf(data);
	const banned = ban !== null;
	const signedIn = Boolean(data);

	useEffect(
		() =>
			onBanned(() => {
				client
					.invalidateQueries({ queryKey: keys.account })
					.catch(() => undefined);
			}),
		[client]
	);

	// Back in front: asked at once.
	useEffect(() => {
		if (banned && activity === "active") {
			client
				.invalidateQueries({ queryKey: keys.account })
				.catch(() => undefined);
		}
	}, [activity, banned, client]);

	// Lifted: everything titan.tf refused meanwhile is asked again.
	const was = useRef(banned);
	useEffect(() => {
		if (was.current && !banned && signedIn) {
			client.invalidateQueries().catch(() => undefined);
			liveConnection.restart();
		}
		was.current = banned;
	}, [banned, client, signedIn]);

	return ban;
}
