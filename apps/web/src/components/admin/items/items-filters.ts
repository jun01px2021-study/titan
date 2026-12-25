// Filters, sorts and views of the staff Items list, kept in the address bar.
import {
	CONSUMABLE_KIND_TYPES,
	CONSUMABLE_TYPE,
	consumableKindOf,
} from "@hype/contracts/consumable-kinds";
import {
	kindFilter,
	kindsOfType,
	typeFilterName,
	typeFilterOf,
} from "@hype/contracts/item-type-filter";
import { ITEM_QUALITIES, qualityColor } from "@hype/contracts/items";
import {
	ITEM_KIND_GROUP_LABEL,
	ITEM_KIND_GROUPS,
	type ItemKindGroup,
} from "@hype/contracts/staff-item-kinds";
import {
	STAFF_ITEM_SORTS,
	STAFF_ITEM_STATES,
	type StaffItemSort,
	type StaffItemState,
} from "@hype/contracts/staff-items";

import type { ListFilter } from "@/components/items/picker/list-bar";
import type { FilterValue } from "@/components/items/picker/model";

export const ITEM_FILTER_DEFAULTS = {
	kind: "",
	q: "",
	quality: "",
	sort: "name",
	state: "",
	type: "",
	view: "table",
};
export type ItemFilters = typeof ITEM_FILTER_DEFAULTS;

export const PAGE_SIZE = 50;
export const MIN_QUERY_LENGTH = 2;
export const ANY = "any";

const SORT_LABEL: Record<StaffItemSort, string> = {
	name: "Name A to Z",
	newest: "Newest first",
	owned: "Most owned",
	priceHigh: "Price high to low",
	priceLow: "Price low to high",
	sold: "Most sold",
};

/** The sorts as `ListBar` takes them. */
export const ITEM_SORTS = { labels: SORT_LABEL, options: STAFF_ITEM_SORTS };

const STATE_LABEL: Record<StaffItemState, string> = {
	discounted: "On sale",
	featured: "Featured",
	giftable: "Giftable",
	hidden: "Hidden from the shop",
	marketable: "Marketable",
	noSource: "No known source",
	retired: "Retired",
	shop: "In the shop",
	tradable: "Tradable",
};

const facet = (value: string): FilterValue => ({ value });

const stateName = (state: string): string =>
	STATE_LABEL[state as StaffItemState] ?? state;

const kindName = (kind: string): string =>
	ITEM_KIND_GROUP_LABEL[kind as ItemKindGroup] ?? kind;

/** Rarities, lowest first, with the counts of the current search. */
export const qualityFacets = (
	counts: Record<string, number> | undefined
): FilterValue[] =>
	ITEM_QUALITIES.filter((quality) => !counts || (counts[quality] ?? 0) > 0).map(
		(quality) => ({ count: counts?.[quality], value: quality })
	);

/** The types to filter by: tools and Paint Cans under Consumable (#1829). */
export const typeFilters = (types: readonly string[]): string[] => {
	const nested = new Set<string>(CONSUMABLE_KIND_TYPES);
	return types
		.filter((type) => !nested.has(type))
		.flatMap((type) =>
			type === CONSUMABLE_TYPE
				? [type, ...kindsOfType(type).map(({ id }) => kindFilter(id, type))]
				: [type]
		);
};

/** The filters of the list as `ListBar` takes them. */
export const itemFilters = (
	filters: ItemFilters,
	types: readonly string[],
	counts: Record<string, number> | undefined,
	set: (patch: Partial<ItemFilters>) => void
): ListFilter[] => [
	{
		anyLabel: "All types",
		display: typeFilterName,
		facets: typeFilters(types).map(facet),
		label: "Type",
		onChange: (type) => set({ type }),
		// An old link can name a tool itself: that is its sub-category now.
		value: consumableKindOf(filters.type)
			? typeFilterOf(filters.type)
			: filters.type,
	},
	{
		anyLabel: "All rarities",
		colorOf: qualityColor,
		facets: qualityFacets(counts),
		label: "Rarity",
		onChange: (quality) => set({ quality }),
		value: filters.quality,
	},
	{
		anyLabel: "Any kind",
		display: kindName,
		facets: ITEM_KIND_GROUPS.map(facet),
		label: "Kind",
		onChange: (kind) => set({ kind }),
		value: chosen(kindOf(filters.kind)),
	},
	{
		anyLabel: "Any state",
		display: stateName,
		facets: STAFF_ITEM_STATES.map(facet),
		label: "State",
		onChange: (state) => set({ state }),
		value: chosen(stateOf(filters.state)),
	},
];

const oneOf = <T extends string>(
	values: readonly T[],
	value: string,
	fallback: T
): T => (values.includes(value as T) ? (value as T) : fallback);

export const sortOf = (value: string): StaffItemSort =>
	oneOf(STAFF_ITEM_SORTS, value, "name");

export const stateOf = (value: string): StaffItemState | typeof ANY =>
	oneOf([...STAFF_ITEM_STATES, ANY], value, ANY);

export const kindOf = (value: string): ItemKindGroup | typeof ANY =>
	oneOf([...ITEM_KIND_GROUPS, ANY], value, ANY);

/** `ListBar` has "" for no filter. */
const chosen = (value: string): string => (value === ANY ? "" : value);

export const viewOf = (value: string): "table" | "grid" =>
	value === "grid" ? "grid" : "table";

/** Whether anything narrows the list (for the empty state's wording). */
export const isNarrowed = (filters: ItemFilters): boolean =>
	Boolean(
		filters.q ||
			filters.quality ||
			filters.type ||
			filters.kind ||
			filters.state
	);
