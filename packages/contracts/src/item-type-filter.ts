// The one type filter of every list of items (#1781): the Shop's categories,
// the inventory, the item catalog, the Marketplace and the item pickers. A
// filter value is a stored item type ("Trail") or, for what is worn on the
// site, the type and a kind of it ("Site Look.hat"), so each list can show the
// kinds of ./site-look-kinds under the same names and in the same order.
import { PRESENT_TYPE } from "./gift-wrap";
import { itemFilterType, itemTypeName } from "./item-type-names";
import { isSiteLookType, SITE_ITEM_TYPE, SITE_THEME_TYPE } from "./site-items";
import {
	SITE_LOOK_KINDS,
	type SiteLookFields,
	type SiteLookKind,
	siteKindOf,
} from "./site-look-kinds";

const KIND_PREFIX = `${SITE_ITEM_TYPE}.`;

/** The filter value of one kind of site look: "Site Look.hat". */
export const kindFilter = (kind: string): string => `${KIND_PREFIX}${kind}`;

/** Stored types that were a filter of their own before they were a kind. */
const KIND_OF_OLD_FILTER: ReadonlyMap<string, string> = new Map([
	[SITE_THEME_TYPE.toLowerCase(), kindFilter("theme")],
]);

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The kind a filter value names, whatever its case; null for a whole type. */
export const kindOfFilter = (value: string): SiteLookKind | null =>
	SITE_LOOK_KINDS.find((kind) => same(kindFilter(kind.id), value)) ?? null;

/**
 * The filter value for what a link or a player asks for: the name players see
 * or the stored one ("Battle Cry"), in any case for a kind of site look, and
 * the old "Profile Theme" as the kind it is now.
 */
export function typeFilterOf(value: string): string {
	const asked = value.trim();
	const kind = kindOfFilter(asked);
	return kind
		? kindFilter(kind.id)
		: (KIND_OF_OLD_FILTER.get(asked.toLowerCase()) ?? itemFilterType(asked));
}

/** The type part of a filter value: "Site Look.hat" is a "Site Look". */
export const filterBaseType = (value: string): string =>
	kindOfFilter(value) ? SITE_ITEM_TYPE : value;

/** The filter values an item is listed under: its type, and its kind. */
export function itemFilterKeys(item: SiteLookFields): string[] {
	if (!item.type) {
		return [];
	}
	const base = itemFilterType(item.type);
	const kind = isSiteLookType(item.type) ? siteKindOf(item) : null;
	return kind ? [base, kindFilter(kind)] : [base];
}

/** The test of a list filtered by `filter` ("" or missing: every item). */
export function typeFilterTest(
	filter: string | null | undefined
): (item: SiteLookFields) => boolean {
	if (!filter) {
		return () => true;
	}
	const wanted = typeFilterOf(filter);
	return (item) => itemFilterKeys(item).some((key) => same(key, wanted));
}

/** What players read for a filter: "Site Look: Hats", "Battle Cry", "Presents". */
export function typeFilterName(value: string): string {
	if (value === PRESENT_TYPE) {
		return "Presents";
	}
	const kind = kindOfFilter(value);
	return kind
		? `${itemTypeName(SITE_ITEM_TYPE)}: ${kind.plural}`
		: itemTypeName(value);
}

const kindRank = (value: string) => {
	const kind = kindOfFilter(value);
	return kind ? SITE_LOOK_KINDS.indexOf(kind) : -1;
};

/** Types by the name players read; the kinds in their own order, after theirs. */
export const compareTypeFilters = (a: string, b: string): number =>
	itemTypeName(filterBaseType(a)).localeCompare(
		itemTypeName(filterBaseType(b)),
		"en"
	) || kindRank(a) - kindRank(b);
