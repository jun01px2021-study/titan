// Which of a player's items an inventory page lists, and how many each filter
// would list (#1547). Works on the copies per definition that listInventory
// already counted, so a filter or its counts never read the database again.
import type {
	InventoryFacet,
	InventoryFacets,
} from "@hype/contracts/inventory";
import { isKeepsakeItemType } from "@hype/contracts/item-schema";
import {
	itemFilterType,
	itemTypeSearchTexts,
} from "@hype/contracts/item-type-names";
import { ITEM_QUALITIES, normalizeQuality } from "@hype/contracts/items";

import { isFlairLocked } from "../market/tradable";
import { staysWithOwner } from "../medals/locked";
import type { InventoryMode } from "./catalog";
import type { CatalogItem } from "./catalog-cache";

/** What the owner's collection book has, and what it has a place for (#1619). */
export interface OwnBook {
	collected: { has: (itemId: string) => boolean };
	holds: { has: (itemId: string) => boolean };
}

export interface PageFilters {
	/** In the collection book, or fit for it and not in it yet (`ownBook`). */
	book?: "in" | "missing";
	/** An item type, by its stored or its player-facing name; "Any" for all. */
	category?: string;
	/** Copies of one item only: its id or its legacy number. */
	item?: string;
	mode: InventoryMode;
	/** The owner's book; without it nothing is filtered or counted by it. */
	ownBook?: OwnBook | null;
	quality?: string;
	search?: string;
	/** Only what may be listed or traded on the Marketplace. */
	tradable?: boolean;
}

interface Owned {
	count: number;
	item: CatalogItem;
}

/** Medals, bounty heads and Flair earned by play stay with their owner. */
const isTradable = (item: CatalogItem): boolean =>
	!(staysWithOwner(item) || isFlairLocked(item));

/** The quality's name as players read it, whatever its case in the catalogue. */
const qualityOf = (quality: string): string =>
	normalizeQuality(quality) ?? quality.trim();

/**
 * In-memory legacy search (UPPER(quality name) LIKE / name ILIKE). A new type
 * name also finds the stored one (#846: "Battle Cry: X", "Battle Call: X").
 */
function matchesSearch(item: CatalogItem, search: string): boolean {
	return itemTypeSearchTexts(search).some(
		(text) =>
			item.searchName.includes(text.toUpperCase()) ||
			item.name.toLowerCase().includes(text.toLowerCase())
	);
}

const isItem = (item: CatalogItem, ref: string): boolean =>
	item.id === ref.toLowerCase() || String(item.legacyId ?? "") === ref;

/** Which half of the book filter an item is in; null for neither. */
function bookSide(
	item: CatalogItem,
	book: OwnBook | null | undefined
): "in" | "missing" | null {
	if (!book) {
		return null;
	}
	if (book.collected.has(item.id)) {
		return "in";
	}
	return book.holds.has(item.id) ? "missing" : null;
}

/** One test per filter, and `base` for the mode, the search and one item. */
function filterTests(filters: PageFilters) {
	const type =
		filters.category && filters.category !== "Any"
			? itemFilterType(filters.category)
			: null;
	const quality = filters.quality ? qualityOf(filters.quality) : null;
	const search = filters.search?.trim() ?? "";
	const deleting = filters.mode === "delete";
	// Quick sell / quick delete only show items with a price.
	const priced = deleting || filters.mode === "sell";
	const { book, item: only, ownBook } = filters;
	return {
		base: (item: CatalogItem) =>
			(!priced || item.price > 0) &&
			// Badges, medals and bounty heads are never deleted (#1469).
			!(deleting && isKeepsakeItemType(item.type)) &&
			(!only || isItem(item, only)) &&
			(!search || matchesSearch(item, search)),
		book: (item: CatalogItem) => !book || bookSide(item, ownBook) === book,
		quality: (item: CatalogItem) =>
			quality === null || qualityOf(item.quality) === quality,
		tradable: (item: CatalogItem) => !filters.tradable || isTradable(item),
		type: (item: CatalogItem) =>
			type === null || itemFilterType(item.type) === type,
	};
}

/** The owned definitions the page lists. */
export function pageDefs<T extends Owned>(
	owned: readonly T[],
	filters: PageFilters
): T[] {
	const tests = filterTests(filters);
	return owned.filter(
		({ item }) =>
			tests.type(item) &&
			tests.quality(item) &&
			tests.tradable(item) &&
			tests.book(item) &&
			tests.base(item)
	);
}

const add = (counts: Map<string, number>, value: string, n: number) =>
	counts.set(value, (counts.get(value) ?? 0) + n);

const facetsOf = (counts: Map<string, number>): InventoryFacet[] =>
	[...counts].map(([value, count]) => ({ count, value }));

const rarity = (quality: string): number =>
	(ITEM_QUALITIES as readonly string[]).indexOf(quality);

/**
 * How many rows each choice of a filter would list, with the other filters as
 * they are: what the grid shows after a click on that choice.
 */
export function pageFacets(
	owned: readonly Owned[],
	filters: PageFilters
): InventoryFacets {
	const tests = filterTests(filters);
	const types = new Map<string, number>();
	const qualities = new Map<string, number>();
	const book = { in: 0, missing: 0 };
	const tally = { locked: 0, tradable: 0 };
	for (const { count, item } of owned.filter((def) => tests.base(def.item))) {
		// Grouped, every definition is one row.
		const rows = filters.mode === "group" ? 1 : count;
		const type = tests.type(item);
		const quality = tests.quality(item);
		const inBook = tests.book(item);
		const trades = tests.tradable(item);
		const side = bookSide(item, filters.ownBook);
		if (quality && trades && inBook) {
			add(types, itemFilterType(item.type), rows);
		}
		if (type && trades && inBook) {
			add(qualities, qualityOf(item.quality), rows);
		}
		if (type && quality && trades && side) {
			book[side] += rows;
		}
		if (type && quality && inBook) {
			tally[isTradable(item) ? "tradable" : "locked"] += rows;
		}
	}
	return {
		...(filters.ownBook ? { book } : {}),
		locked: tally.locked,
		qualities: facetsOf(qualities).sort(
			(a, b) =>
				rarity(b.value) - rarity(a.value) || a.value.localeCompare(b.value)
		),
		tradable: tally.tradable,
		types: facetsOf(types),
	};
}
