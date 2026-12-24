// Which item of a class a .pop file means by a name (#1303, #1961).

import type { CatalogEntry, ClassCatalog } from "@hype/tf-stage";

import { stockWeaponIndex } from "./stock-weapons";

const THE = /^the /;

/** Item names match without their capitals and a leading "The". */
export const itemKey = (name: string): string =>
	name.trim().toLowerCase().replace(THE, "");

export interface NamedItem {
	defindex: number;
	entry: CatalogEntry;
}

const byName = new WeakMap<ClassCatalog, Map<string, NamedItem>>();

/** The class's items by name, listed once a catalog. */
function namesOf(catalog: ClassCatalog): Map<string, NamedItem> {
	const known = byName.get(catalog);
	if (known) {
		return known;
	}
	const names = new Map(
		Object.entries(catalog.items).map(([defindex, entry]) => [
			itemKey(entry.n),
			{ defindex: Number(defindex), entry },
		])
	);
	byName.set(catalog, names);
	return names;
}

/** The class's item of this name, a stock weapon by its TF_WEAPON_ one. */
export function namedItem(
	catalog: ClassCatalog,
	name: string
): NamedItem | undefined {
	const stock = stockWeaponIndex(name);
	if (stock === null) {
		return namesOf(catalog).get(itemKey(name));
	}
	const entry = catalog.items[String(stock)];
	return entry && { defindex: stock, entry };
}
