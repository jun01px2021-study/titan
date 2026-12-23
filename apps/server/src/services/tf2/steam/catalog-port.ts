// Steam's GetPlayerItems names no item: it sends definition indexes. Names,
// icons and the classes that can use an item come from the TF2 item catalog
// of the trading board, which registers itself here when it loads. The port
// is the few lookups the backpack mapping needs, so this module does not
// depend on where the catalog reads its files.

import type { CatalogItem } from "@hype/contracts/tf2-trading/items";

import type { FaceCatalog } from "../catalog/item-face";

export interface Tf2ItemCatalog extends FaceCatalog {
	/** The catalog entry of a definition index. */
	item: (defindex: number) => CatalogItem | undefined;
	/** The weapon and skin of an older skin with a defindex of its own. */
	legacySkin: (
		defindex: number
	) => { skin: number; weapon: number } | undefined;
}

let registered: Tf2ItemCatalog | null = null;

/** Registers the catalog backpack reads name items with (null removes it). */
export function setTf2ItemCatalog(catalog: Tf2ItemCatalog | null): void {
	registered = catalog;
}

export function getTf2ItemCatalog(): Tf2ItemCatalog | null {
	return registered;
}
