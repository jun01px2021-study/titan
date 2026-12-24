// The one type filter of every list of items (#1781): the Shop's categories,
// the inventory, the item catalog, the Marketplace and the item pickers. A
// filter value is a stored item type ("Trail") or, for a type with kinds, the
// type and a kind of it ("Site Look.hat", "Consumable.tool"), so each list can
// show the kinds of ./site-look-kinds and ./consumable-kinds under the same
// names and in the same order.
import {
	CONSUMABLE_KINDS,
	CONSUMABLE_TYPE,
	consumableKindOf,
} from "./consumable-kinds";
import { PRESENT_TYPE } from "./gift-wrap";
import { itemFilterType, itemTypeName } from "./item-type-names";
import { listedKind, POSE_KIND, POSE_KINDS } from "./poses";
import {
	isSiteLookType,
	SITE_ITEM_TYPE,
	SITE_THEME_TYPE,
	WEBSITE_THEME_TYPE,
} from "./site-items";
import {
	LISTED_LOOK_KINDS,
	type SiteLookFields,
	siteKindOf,
} from "./site-look-kinds";

/** One kind of a type: a chip under the type's own. */
export interface TypeKind {
	id: string;
	/** All of them, for chips, filters and titles: "Hats". */
	plural: string;
}

/** The types with kinds. A new one is one entry here and in `itemFilterKeys`. */
const KINDS_OF_TYPE: Readonly<Record<string, readonly TypeKind[]>> = {
	[CONSUMABLE_TYPE]: CONSUMABLE_KINDS,
	[SITE_ITEM_TYPE]: LISTED_LOOK_KINDS,
};

/** The kinds of a type, in the order its chips have; none for most types. */
export const kindsOfType = (type: string): readonly TypeKind[] =>
	Object.hasOwn(KINDS_OF_TYPE, type) ? (KINDS_OF_TYPE[type] ?? []) : [];

/** The filter value of one kind of a type: "Site Look.hat". */
export const kindFilter = (
	kind: string,
	type: string = SITE_ITEM_TYPE
): string => `${type}.${kind}`;

/** A kind behind a filter value, with the type it is a kind of. */
interface FilterKind extends TypeKind {
	/** Its place among the kinds of its type. */
	rank: number;
	type: string;
}

const KIND_OF_FILTER: ReadonlyMap<string, FilterKind> = new Map(
	Object.entries(KINDS_OF_TYPE).flatMap(([type, kinds]) =>
		kinds.map(({ id, plural }, rank): [string, FilterKind] => [
			kindFilter(id, type).toLowerCase(),
			{ id, plural, rank, type },
		])
	)
);

/** What was a filter of its own before: stored types that are a kind now, and
 * the kinds that are poses now (#1968). */
const KIND_OF_OLD_FILTER: ReadonlyMap<string, string> = new Map([
	[SITE_THEME_TYPE.toLowerCase(), kindFilter("theme")],
	[WEBSITE_THEME_TYPE.toLowerCase(), kindFilter("siteTheme")],
	...POSE_KINDS.map((kind): [string, string] => [
		kindFilter(kind).toLowerCase(),
		kindFilter(POSE_KIND),
	]),
	...CONSUMABLE_KINDS.flatMap(({ id, types }) =>
		types.map((type): [string, string] => [
			type.toLowerCase(),
			kindFilter(id, CONSUMABLE_TYPE),
		])
	),
]);

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The kind a filter value names, whatever its case; null for a whole type. */
export const kindOfFilter = (value: string): FilterKind | null =>
	KIND_OF_FILTER.get(value.toLowerCase()) ?? null;

/**
 * The filter value for what a link or a player asks for: the name players see
 * or the stored one ("Battle Cry"), in any case for a kind, and an old type
 * ("Profile Theme", "Strangifier") as the kind it is now.
 */
export function typeFilterOf(value: string): string {
	const asked = value.trim();
	const kind = kindOfFilter(asked);
	return kind
		? kindFilter(kind.id, kind.type)
		: (KIND_OF_OLD_FILTER.get(asked.toLowerCase()) ?? itemFilterType(asked));
}

/** The type part of a filter value: "Site Look.hat" is a "Site Look". */
export const filterBaseType = (value: string): string =>
	kindOfFilter(value)?.type ?? value;

/** The filter values an item is listed under: its type, and its kind. */
export function itemFilterKeys(item: SiteLookFields): string[] {
	if (!item.type) {
		return [];
	}
	const base = itemFilterType(item.type);
	const look = isSiteLookType(item.type) ? siteKindOf(item) : null;
	const kind = look ? listedKind(look) : consumableKindOf(item.type)?.id;
	return kind ? [base, kindFilter(kind, base)] : [base];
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
		? `${itemTypeName(kind.type)}: ${kind.plural}`
		: itemTypeName(value);
}

const kindRank = (value: string) => kindOfFilter(value)?.rank ?? -1;

/** Types by the name players read; the kinds in their own order, after theirs. */
export const compareTypeFilters = (a: string, b: string): number =>
	itemTypeName(filterBaseType(a)).localeCompare(
		itemTypeName(filterBaseType(b)),
		"en"
	) || kindRank(a) - kindRank(b);
