import {
	type InfiniteData,
	type UseInfiniteQueryResult,
	useInfiniteQuery,
} from "@tanstack/react-query";

import { api } from "@/lib/api-client";
import {
	type GridView,
	isFirstView,
	nextPageOf,
	pageParams,
} from "./grid-view";
import { INVENTORY_KEY } from "./hooks";
import type { InventoryMode, InventoryPage } from "./types";

/**
 * A view of a player's items, page by page. `first` is the page the server
 * already fetched, and the mode it is in, to start with.
 */
export const useItemPages = (
	user: string,
	view: GridView,
	enabled: boolean,
	first?: { mode: InventoryMode; page: InventoryPage | undefined }
) =>
	useInfiniteQuery({
		enabled,
		getNextPageParam: nextPageOf,
		initialData:
			first?.page && isFirstView(view, first.mode)
				? { pageParams: [1], pages: [first.page] }
				: undefined,
		initialPageParam: 1,
		queryFn: ({ pageParam }) =>
			api.get<InventoryPage>(
				`/api/inventory/users/${encodeURIComponent(user)}/items`,
				pageParams(view, pageParam)
			),
		queryKey: [...INVENTORY_KEY, "items", user, view],
		// `initialData` is optional: the result can still be pending.
	}) as UseInfiniteQueryResult<InfiniteData<InventoryPage>>;
