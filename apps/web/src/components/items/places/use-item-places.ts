"use client";

// Where an item is on the site, for the links and the "In your book" mark of
// the item popover and the item window (#1619). Everything that asks about the
// same copy shares one answer.
import type { ItemPlaces } from "@hype/contracts/item-places";
import { useQuery } from "@tanstack/react-query";

import { INVENTORY_KEY } from "@/components/inventory/hooks";
import { useIsSample } from "@/components/site/skullet";
import { api } from "@/lib/api-client";

const PLACES_STALE_MS = 30_000;

/** `copy` is the id or the serial of the copy shown, when it is a copy. */
export function useItemPlaces(
	itemId: string | null | undefined,
	copy: number | string | null | undefined
) {
	const sample = useIsSample();
	const id = itemId ?? "";
	const asked = copy ? String(copy) : undefined;
	return useQuery({
		enabled: Boolean(id) && !sample,
		queryFn: () =>
			api.get<ItemPlaces>(`/api/inventory/places/${encodeURIComponent(id)}`, {
				copy: asked,
			}),
		// Under the inventory's key: read again after anything that moves items.
		queryKey: [...INVENTORY_KEY, "places", id, asked ?? ""],
		staleTime: PLACES_STALE_MS,
	});
}
