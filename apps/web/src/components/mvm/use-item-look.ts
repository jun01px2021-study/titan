"use client";

// The picture and the name of an item a .pop file names (#1303), for its
// Tf2ItemTile: looked up in the class's item list, then by name among all
// items.

import type { CatalogEntry, TfClass } from "@hype/tf-stage";
import { queryOptions, useQueries, useQuery } from "@tanstack/react-query";

import { useCatalog } from "@/components/tf2/use-catalog";
import { type WornFigure, wornFigure } from "@/components/tf2/worn-figure";
import { itemKey, namedItem } from "@/lib/mvm/item-names";
import { stockWeaponIndex } from "@/lib/mvm/stock-weapons";
import { searchCatalog } from "@/lib/tf2/trading";

/** The server's name search takes up to 60 characters. */
const MAX_SEARCH = 60;
const LOOKUP_LIMIT = 10;

/** All items by one name, asked for once an hour. */
const nameQuery = (key: string) =>
	queryOptions({
		queryFn: () =>
			searchCatalog({ limit: LOOKUP_LIMIT, q: key.slice(0, MAX_SEARCH) }),
		queryKey: ["tf2", "missions", "item", key],
		staleTime: 60 * 60_000,
	});

/** The slot of an item of the class, "cosmetic" for a hat; null if unknown. */
export function useSlotOf(
	cls: TfClass | null
): (name: string) => string | null {
	const { catalog } = useCatalog(cls ?? "scout", cls !== null);
	return (name) =>
		(cls && catalog ? namedItem(catalog, name)?.entry.s : undefined) ?? null;
}

/** The slots of a catalog entry, as the item preview card writes them. */
const SLOT_NAMES: Readonly<Record<string, string>> = {
	building: "Building",
	cosmetic: "Cosmetic",
	melee: "Melee",
	pda: "PDA",
	pda2: "PDA",
	primary: "Primary",
	secondary: "Secondary",
};

/** What a Tf2ItemTile takes to draw the item; no picture until it is found. */
interface ItemLook {
	/** Its class with it on, for the preview card's 3D view. */
	figure?: WornFigure;
	/** Backpack icon of an item of the class: its preview card opens. */
	icon?: string;
	name: string;
	slot?: string;
	/** The picture's address, for an item found by name among all items. */
	src?: string;
}

export function useItemLook(name: string, cls: TfClass | null): ItemLook {
	const { catalog, state } = useCatalog(cls ?? "scout", cls !== null);
	const key = itemKey(name);
	const stock = stockWeaponIndex(name);
	const named = catalog ? namedItem(catalog, name) : undefined;
	const known = named?.entry;
	const settled = cls === null || state !== "loading";
	const { data: found } = useQuery({
		...nameQuery(key),
		enabled: settled && !known && stock === null && key !== "",
	});
	if (named && known) {
		return {
			figure: wornFigure(catalog, { defindex: named.defindex }),
			icon: known.i,
			name: known.n,
			slot: SLOT_NAMES[known.s],
		};
	}
	const match = found?.find((item) => itemKey(item.name) === key);
	return { name: match?.name ?? name, src: match?.iconUrl };
}

/** What is known of an item a .pop file names. */
export interface KnownItem {
	defindex: number;
	/** Only for an item its class can use. */
	entry?: CatalogEntry;
	hat: boolean;
}

/** What each of these names is; undefined for one that is not known (yet). */
export function useKnownItems(
	cls: TfClass | null,
	names: readonly string[]
): (name: string) => KnownItem | undefined {
	const { catalog, state } = useCatalog(cls ?? "scout", cls !== null);
	const settled = cls === null || state !== "loading";
	const strange = settled
		? names.filter(
				(name) =>
					name.trim() &&
					stockWeaponIndex(name) === null &&
					!(catalog && namedItem(catalog, name))
			)
		: [];
	const keys = [...new Set(strange.map(itemKey))];
	const found = useQueries({ queries: keys.map(nameQuery) });
	const others = new Map(
		keys.map((key, at) => [
			key,
			found[at]?.data?.find((item) => itemKey(item.name) === key),
		])
	);
	return (name) => {
		const own = catalog ? namedItem(catalog, name) : undefined;
		if (own) {
			return { ...own, hat: own.entry.s === "cosmetic" };
		}
		const other = others.get(itemKey(name));
		return (
			other && { defindex: other.defindex, hat: other.kind === "cosmetic" }
		);
	};
}
