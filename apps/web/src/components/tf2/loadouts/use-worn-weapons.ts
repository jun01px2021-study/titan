"use client";

// The weapons of the TF2 loadout a class wears on Titan's servers, for the
// screens that show what is in a weapon slot.

import { catalogItem, type TfClass } from "@hype/tf-stage";
import { useQuery } from "@tanstack/react-query";

import { getLoadout } from "@/lib/tf2/loadouts";

import { useCatalog } from "../use-catalog";
import { loadoutDetailKey, useActiveLoadouts } from "./loadout-queries";

export interface WornWeapon {
	defindex: number;
	icon?: string;
	name: string;
}

/** By TF2's own slot name; empty while no loadout of the class is in use, or
 * while loadouts are switched off on the servers. */
export function useWornWeapons(
	cls: TfClass
): Readonly<Partial<Record<string, WornWeapon>>> {
	const { data } = useActiveLoadouts();
	const slug = data?.enabled
		? data.active.find((row) => row.class === cls)?.slug
		: undefined;
	const worn = useQuery({
		enabled: slug !== undefined,
		queryFn: () => getLoadout(slug ?? ""),
		queryKey: loadoutDetailKey(slug ?? ""),
		staleTime: 30_000,
	});
	const { catalog } = useCatalog(cls, slug !== undefined);
	if (!(slug && catalog && worn.data)) {
		return {};
	}
	return Object.fromEntries(
		worn.data.payload.items.flatMap(({ defindex, slot }) => {
			const entry = catalogItem(catalog, defindex);
			return entry && slot !== "cosmetic" && slot !== "taunt"
				? [[slot, { defindex, icon: entry.i, name: entry.n }]]
				: [];
		})
	);
}
