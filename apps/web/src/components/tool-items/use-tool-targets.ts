"use client";

import type { InventoryRow } from "@hype/contracts/inventory";
import { useQuery } from "@tanstack/react-query";

import { INVENTORY_KEY } from "@/components/inventory/hooks";
import { api } from "@/lib/api-client";

/**
 * The owned copies a tool item can be used on (one row per copy), read from
 * the loadout's list of one item type. A wrapped present is never one of them.
 */
export function useToolTargets({
	category,
	enabled,
	fits,
}: {
	/** The item type: "Name Tag", "Player Title". */
	category: string;
	enabled: boolean;
	/** Can the tool be used on this type? */
	fits: (type: string) => boolean;
}) {
	return useQuery({
		enabled,
		queryFn: () =>
			api.get<{ items: InventoryRow[] }>("/api/inventory/loadout/options", {
				category,
			}),
		queryKey: [...INVENTORY_KEY, "loadout-options", category],
		select: (data) => data.items.filter((row) => fits(row.type) && !row.wrap),
	});
}

export type ToolTargets = ReturnType<typeof useToolTargets>;
