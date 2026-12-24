import type { InventoryPage } from "@hype/contracts/inventory";
import { useQuery } from "@tanstack/react-query";

import { INVENTORY_KEY } from "@/components/inventory/hooks";
import { api } from "@/lib/api-client";

/** Your own copies a tool item can be used on, one row per copy (#1358). */
export const useOwnedCopies = (
	enabled: boolean,
	search: string,
	fits: (type: string) => boolean
) =>
	useQuery({
		enabled,
		queryFn: () =>
			api.get<InventoryPage>("/api/inventory/users/me/items", {
				limit: 500,
				mode: "inspect",
				...(search ? { search } : {}),
			}),
		queryKey: [...INVENTORY_KEY, "tool-targets", search],
		select: (page) => page.items.filter((row) => fits(row.type) && !row.wrap),
	});
