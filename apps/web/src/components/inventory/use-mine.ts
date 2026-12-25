"use client";

import type { CatalogMine } from "@hype/contracts/item-catalog-schemas";
import { useQuery } from "@tanstack/react-query";

import { useIsSample } from "@/components/site/skullet";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { INVENTORY_KEY } from "./hooks";

export const minePath = (itemId: string, copyId?: string) => {
	const path = `/api/items/catalog/${encodeURIComponent(itemId)}/mine`;
	return copyId ? `${path}?copy=${encodeURIComponent(copyId)}` : path;
};

/**
 * The signed-in player's copies of an item, and what one press does with them.
 * Under the inventory's key: read again after anything that moves items. With
 * `copyId`, `copy` is that one, or null when it is not theirs to use.
 */
export function useMine(
	itemId: string,
	copyId?: string
): CatalogMine | undefined {
	const sample = useIsSample();
	const { data: me } = useMe();
	const { data } = useQuery({
		enabled: Boolean(me) && !sample,
		queryFn: () => api.get<CatalogMine>(minePath(itemId, copyId)),
		queryKey: [...INVENTORY_KEY, "mine", itemId, copyId ?? null],
		staleTime: 30_000,
	});
	return me && !sample ? data : undefined;
}
