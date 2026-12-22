"use client";

import { CHEST_PAGE_SIZE } from "@hype/contracts/inventory";
import { useInfiniteQuery } from "@tanstack/react-query";

import { api } from "@/lib/api-client";
import { INVENTORY_KEY } from "./hooks";
import type { ChestList, InventoryRow } from "./types";

/**
 * The player's unopened chests: one page of CHEST_PAGE_SIZE at first, one more
 * per "Show more" (one account can hold thousands of chests, and the whole
 * list froze the page), and every kind they hold with its count.
 */
export function useChestList(enabled = true) {
	const query = useInfiniteQuery({
		enabled,
		getNextPageParam: (last: ChestList) =>
			last.page < last.pages ? last.page + 1 : undefined,
		initialPageParam: 1,
		queryFn: ({ pageParam }) =>
			api.get<ChestList>("/api/inventory/chests", {
				limit: CHEST_PAGE_SIZE,
				page: pageParam,
			}),
		queryKey: [...INVENTORY_KEY, "chests"],
	});
	const pages = query.data?.pages ?? [];
	return {
		items: uniqueChests(pages.flatMap((p) => p.items)),
		kinds: pages.at(-1)?.kinds ?? [],
		query,
		/** Every chest, drawn or not. */
		total: pages.at(-1)?.total ?? 0,
	};
}

/** Pages fetched while the list changed can repeat a chest; draw it once. */
function uniqueChests(rows: InventoryRow[]): InventoryRow[] {
	const seen = new Set<string>();
	return rows.filter((row) => {
		if (seen.has(row.id)) {
			return false;
		}
		seen.add(row.id);
		return true;
	});
}
