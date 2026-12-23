"use client";

// The picture and the name of an item a .pop file names (#1303), for its
// Tf2ItemTile: looked up in the class's item list, then by name among all
// items.

import type { CatalogEntry, ClassCatalog, TfClass } from "@hype/tf-stage";
import { useQuery } from "@tanstack/react-query";

import { useCatalog } from "@/components/tf2/use-catalog";
import { stockWeaponIndex } from "@/lib/mvm/stock-weapons";
import { searchCatalog } from "@/lib/tf2/trading";

/** The server's name search takes up to 60 characters. */
const MAX_SEARCH = 60;
const LOOKUP_LIMIT = 10;
const THE = /^the /;

/** Item names match without their capitals and a leading "The". */
export const itemKey = (name: string): string =>
	name.trim().toLowerCase().replace(THE, "");

const byName = new WeakMap<ClassCatalog, Map<string, CatalogEntry>>();

/** The class's item of this name; its names are listed once a catalog. */
function namedItem(catalog: ClassCatalog, key: string) {
	const known = byName.get(catalog);
	if (known) {
		return known.get(key);
	}
	const names = new Map(
		Object.values(catalog.items).map((entry) => [itemKey(entry.n), entry])
	);
	byName.set(catalog, names);
	return names.get(key);
}

/** The class's item a .pop file means by this name. */
function entryOf(
	catalog: ClassCatalog,
	name: string
): CatalogEntry | undefined {
	const stock = stockWeaponIndex(name);
	return stock === null
		? namedItem(catalog, itemKey(name))
		: catalog.items[String(stock)];
}

/** The slot of an item of the class, "cosmetic" for a hat; null if unknown. */
export function useSlotOf(
	cls: TfClass | null
): (name: string) => string | null {
	const { catalog } = useCatalog(cls ?? "scout", cls !== null);
	return (name) =>
		(cls && catalog ? entryOf(catalog, name)?.s : undefined) ?? null;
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
	const known = catalog ? entryOf(catalog, name) : undefined;
	const settled = cls === null || state !== "loading";
	const { data: found } = useQuery({
		enabled: settled && !known && stock === null && key !== "",
		queryFn: () =>
			searchCatalog({ limit: LOOKUP_LIMIT, q: key.slice(0, MAX_SEARCH) }),
		queryKey: ["tf2", "missions", "item", key],
		staleTime: 60 * 60_000,
	});
	if (known) {
		return { icon: known.i, name: known.n, slot: SLOT_NAMES[known.s] };
	}
	const match = found?.find((item) => itemKey(item.name) === key);
	return { name: match?.name ?? name, src: match?.iconUrl };
}
