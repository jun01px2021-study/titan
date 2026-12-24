// How many items each type chip of the inventory would list (#1547). Pure
// (bun-tested).
import { kindOfFilter } from "@hype/contracts/item-type-filter";

import { ANY } from "./category-url";
import type { InventoryFacets } from "./types";

/**
 * The categories with their counts, the types with nothing to list last so
 * the row folds them away. Without `facets` (still loading) the categories
 * stay as they are.
 */
export function countedCategories(
	categories: readonly string[],
	facets: InventoryFacets | undefined
): { categories: readonly string[]; counts?: Record<string, number> } {
	if (!facets) {
		return { categories };
	}
	const found = new Map(facets.types.map(({ count, value }) => [value, count]));
	const counts: Record<string, number> = {};
	for (const name of categories) {
		counts[name] = found.get(name) ?? 0;
	}
	// A kind of site look is counted under its type already, and so is a present
	// you wrapped yourself: under what is inside (#1778).
	counts[ANY] = facets.types.reduce(
		(sum, { count, value }) => (kindOfFilter(value) ? sum : sum + count),
		-(facets.wrapped ?? 0)
	);
	const empty = (name: string) => name !== ANY && counts[name] === 0;
	return {
		categories: [
			...categories.filter((name) => !empty(name)),
			...categories.filter(empty),
		],
		counts,
	};
}
