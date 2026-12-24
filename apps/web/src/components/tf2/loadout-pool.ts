// Everything the TF2 builder offers for a slot, from the class's item catalog,
// and the search over it. No React here.

import type { CatalogEntry, ClassCatalog } from "@hype/tf-stage";

import { goldEntry, goldWords } from "./gold-items";
import { type SlotId, slotKind } from "./loadout-kit";

/** What the item data calls a watch and is not one: a crafting token. */
const TOKEN = /^Slot Token/;

/** Whether the builder offers an item: a hat or weapon that has a picture
 * and a model, a newer one whose model is not made yet, a watch with a picture
 * and every taunt. */
function offered(entry: CatalogEntry): boolean {
	if (entry.s === "pda2") {
		return Boolean(entry.i) && !TOKEN.test(entry.n);
	}
	return Boolean(entry.s === "taunt" || entry.nm || (entry.m && entry.i));
}

/** One item a slot can take. An Australium has its weapon's number. */
export interface PoolItem {
	australium?: true;
	defindex: number;
	entry: CatalogEntry;
}

/**
 * Everything a class can put in a slot, oldest first. TF2 lists many items
 * several times over (stock and its upgradeable twin, one medal per
 * season), so an item of the same name and model shows once. A weapon's
 * Australium comes right after it.
 */
export function poolFor(catalog: ClassCatalog, slot: SlotId): PoolItem[] {
	const kind = slotKind(slot);
	const wanted = kind === "weapon" ? slot : kind;
	const seen = new Set<string>();
	const pool: PoolItem[] = [];
	for (const [key, entry] of Object.entries(catalog.items)) {
		if (entry.s !== wanted || !offered(entry)) {
			continue;
		}
		const twin = `${entry.n}|${entry.m ?? ""}`;
		if (!seen.has(twin)) {
			seen.add(twin);
			const defindex = Number(key);
			const gold = kind === "weapon" && goldEntry(defindex, entry);
			pool.push({ defindex, entry });
			if (gold) {
				pool.push({ australium: true, defindex, entry: gold });
			}
		}
	}
	return pool.sort((a, b) => a.defindex - b.defindex);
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
