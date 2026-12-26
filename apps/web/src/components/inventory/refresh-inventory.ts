import { partialMatchKey, type QueryClient } from "@tanstack/react-query";

import { INVENTORY_QUERIES_KEY } from "@/lib/live/query-keys";

/**
 * Reads every inventory list on the page again. `gone`: a copy that was just
 * sold, deleted or used up. Its window is still closing, so what that shows
 * (the copy, its upgrades, its wrap) is only marked as old: read now, each of
 * them would be "not found" (#2199).
 */
export function refreshInventory(
	client: QueryClient,
	gone?: string
): Promise<void> {
	if (gone === undefined) {
		return client.invalidateQueries({ queryKey: INVENTORY_QUERIES_KEY });
	}
	const goneKey = [...INVENTORY_QUERIES_KEY, "item", gone];
	client
		.invalidateQueries({ queryKey: goneKey, refetchType: "none" })
		.catch(() => undefined);
	return client.invalidateQueries({
		predicate: (query) => !partialMatchKey(query.queryKey, goneKey),
		queryKey: INVENTORY_QUERIES_KEY,
	});
}
