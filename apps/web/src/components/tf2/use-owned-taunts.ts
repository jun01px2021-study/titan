"use client";

// The Titan taunts the player has (#2014): a loadout slot takes only those.

import type { InventoryRow } from "@hype/contracts/inventory";
import { TAUNT_ITEM_TYPE } from "@hype/contracts/taunt-type";
import { titanTauntDefindex } from "@hype/contracts/taunts";
import { useQuery } from "@tanstack/react-query";

import { INVENTORY_KEY } from "@/components/inventory/hooks";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";

/** The effect of an Unusual copy; undefined when they have only plain ones. */
export type OwnedTaunts = ReadonlyMap<number, string | undefined>;

/** By their number in a loadout. A wrapped present is not one of them. */
function ownedBy(rows: readonly InventoryRow[]): OwnedTaunts {
	const owned = new Map<number, string | undefined>();
	for (const { function: slug, unusual, wrap } of rows) {
		const defindex = titanTauntDefindex(slug);
		if (defindex !== undefined && !wrap) {
			owned.set(defindex, owned.get(defindex) ?? unusual?.name);
		}
	}
	return owned;
}

/** Undefined while signed out, not loaded yet or not `wanted`. */
export function useOwnedTaunts(wanted: boolean): OwnedTaunts | undefined {
	const { data: me } = useMe();
	const { data } = useQuery({
		enabled: wanted && Boolean(me),
		queryFn: () =>
			api.get<{ items: InventoryRow[] }>("/api/inventory/loadout/options", {
				category: TAUNT_ITEM_TYPE,
			}),
		queryKey: [...INVENTORY_KEY, "loadout-options", TAUNT_ITEM_TYPE],
	});
	return me && wanted && data ? ownedBy(data.items) : undefined;
}
