// Everything the TF2 builder offers for a slot, from the class's item catalog,
// and the search over it. No React here.

import { poolNumbers } from "@hype/contracts/tf2-items/pool";
import {
	type CatalogEntry,
	type ClassCatalog,
	catalogItem,
} from "@hype/tf-stage";

import { goldEntry, goldWords } from "./gold-items";
import { type SlotId, savedSlot, slotKind } from "./loadout-kit";

/** One item a slot can take. An Australium has its weapon's number. */
export interface PoolItem {
	australium?: true;
	defindex: number;
	entry: CatalogEntry;
}

/**
 * Everything a class can put in a slot, oldest first: the same list a random
 * slot picks from. A weapon's Australium comes right after it.
 */
export function poolFor(catalog: ClassCatalog, slot: SlotId): PoolItem[] {
	const weapon = slotKind(slot) === "weapon";
	return poolNumbers(catalog.items, savedSlot(slot)).flatMap(
		(defindex): PoolItem[] => {
			const entry = catalogItem(catalog, defindex);
			if (!entry) {
				return [];
			}
			const gold = weapon && goldEntry(defindex, entry);
			return gold
				? [
						{ defindex, entry },
						{ australium: true, defindex, entry: gold },
					]
				: [{ defindex, entry }];
		}
	);
}

/** The items whose name holds every word of the search. */
export function searchPool(
	pool: readonly PoolItem[],
	search: string
): readonly PoolItem[] {
	const words = search.toLowerCase().split(" ").filter(Boolean);
	if (words.length === 0) {
		return pool;
	}
	return pool.filter((item) => {
		const name = item.entry.n.toLowerCase() + goldWords(item);
		return words.every((word) => name.includes(word));
	});
}
