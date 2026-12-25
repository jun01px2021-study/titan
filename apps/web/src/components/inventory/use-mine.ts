"use client";

import type { CatalogMine } from "@hype/contracts/item-catalog-schemas";
import { useQuery } from "@tanstack/react-query";

import { useIsSample } from "@/components/site/skullet";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { INVENTORY_KEY } from "./hooks";

export const minePath = (itemId: string) =>
	`/api/items/catalog/${encodeURIComponent(itemId)}/mine`;

/**
 * The signed-in player's copies of an item, and what one press does with them.
 * Under the inventory's key: read again after anything that moves items.
 */
export function useMine(itemId: string): CatalogMine | undefined {
	const sample = useIsSample();
	const { data: me } = useMe();
	const { data } = useQuery({
		enabled: Boolean(me) && !sample,
		queryFn: () => api.get<CatalogMine>(minePath(itemId)),
		queryKey: [...INVENTORY_KEY, "mine", itemId],
		staleTime: 30_000,
	});
	return me && !sample ? data : undefined;
}
