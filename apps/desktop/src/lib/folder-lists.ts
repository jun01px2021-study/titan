// The lists that are read from TF2's folder: the packs, tf/custom and the HUDs
// (#2482). Each read goes through the folder on the disk, and the packs ask
// titan.tf too, so a visit to another page doesn't read them again. They are
// read again after a change made here, once the player was in another window
// (they may have put files in the folder), or after five minutes.
import type { QueryClient } from "@tanstack/react-query";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { keys } from "./keys";

/** How long a list counts as fresh. */
export const FOLDER_LIST_MS = 5 * 60_000;

/** Files changed: every list is read again the next time a page shows it. */
export function folderChanged(client: QueryClient) {
	for (const queryKey of [keys.content, keys.custom]) {
		client
			.invalidateQueries({ queryKey, refetchType: "none" })
			.catch(() => undefined);
	}
}

/**
 * The player is back from another window: the folder's lists on screen are read
 * now, the others and the packs with the next page. What GameBanana was asked
 * (also under `keys.custom`) stays.
 */
export function backInWindow(client: QueryClient) {
	client
		.invalidateQueries({ queryKey: keys.content, refetchType: "none" })
		.catch(() => undefined);
	for (const queryKey of [keys.custom, keys.huds]) {
		client.invalidateQueries({ exact: true, queryKey }).catch(() => undefined);
	}
}

/** Mount once at the app root. */
export function useFolderLists() {
	const client = useQueryClient();
	useEffect(() => {
		const back = () => backInWindow(client);
		window.addEventListener("focus", back);
		return () => window.removeEventListener("focus", back);
	}, [client]);
}
