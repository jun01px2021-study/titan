// The inventory's filters that look at the copy itself and not at its item:
// broken weapons (#1599), the map a kept weapon dropped on (./kept-maps.ts)
// and the gender of a pet (./gender-filter.ts). They narrow the copies before the page groups them by
// item for its other filters (./page-filters.ts).
import type { InventoryFacets } from "@hype/contracts/inventory";
import { InventoryItemModel, type mongoose } from "@hype/db";

import { type CatalogItem, storeCatalog } from "./catalog-cache";
import { petGenders } from "./gender-filter";
import { isKept, keptItemIds, keptMaps } from "./kept-maps";
import { oid } from "./owned-counts";
import { type PageFilters, pageDefs, type pageFacets } from "./page-filters";
import { stackKey } from "./unusual-stacks";

type Owned = Parameters<typeof pageFacets>[0][number];
type Match = Record<string, unknown> & { userId: mongoose.Types.ObjectId };

const BROKEN = { "weapon.brokenAt": { $ne: null } };

interface BrokenRow {
	_id: mongoose.Types.ObjectId;
	itemId: unknown;
	shiny?: boolean | null;
	unusual?: number | null;
}

/**
 * The broken weapons among the copies `match` finds, by the item index. Its
 * own `$and` is where `brokenPart` narrows it: here it asks for them instead.
 */
async function brokenRows(
	match: Match,
	itemIds: readonly string[]
): Promise<BrokenRow[]> {
	const filter: Record<string, unknown> = {
		...match,
		$and: [BROKEN],
		itemId: { $in: itemIds.map(oid) },
	};
	const rows = await InventoryItemModel.find(filter, {
		itemId: 1,
		shiny: 1,
		unusual: 1,
	}).lean<BrokenRow[]>();
	return rows;
}

/**
 * Leaves the broken weapons out, or lists only them. They are looked up first
 * and named by `_id`: the list's own indexes hold `_id` and not `weapon` (as
 * in ./present-view.ts). A broken weapon is never tradable.
 */
async function brokenPart(
	base: Match,
	{ broken, tradable }: PageFilters
): Promise<object[]> {
	if (!(broken || tradable)) {
		return [];
	}
	const rows = await brokenRows(base, await keptItemIds());
	const ids = rows.map((row) => row._id);
	if (broken === "only") {
		return [{ _id: { $in: tradable ? [] : ids } }];
	}
	return ids.length > 0 ? [{ _id: { $nin: ids } }] : [];
}

/** How many rows "Only broken" would list with the other filters as they are. */
async function countBroken(
	match: Match,
	owned: readonly Owned[],
	filters: PageFilters
): Promise<number> {
	if (filters.tradable || filters.gender) {
		return 0;
	}
	// Hidden ones are not among what is `owned` here, so every item is asked.
	const itemIds = filters.broken
		? await keptItemIds()
		: owned.flatMap(({ item }) => (isKept(item) ? [item.id] : []));
	if (itemIds.length === 0) {
		return 0;
	}
	const rows = await brokenRows(match, [...new Set(itemIds)]);
	const items: ReadonlyMap<string, CatalogItem> = await storeCatalog();
	const stacks = new Map<string, Owned>();
	for (const row of rows) {
		const item = items.get(String(row.itemId));
		const effect = row.unusual && row.unusual > 0 ? row.unusual : null;
		const shiny = row.shiny === true;
		const key = stackKey(row.itemId, effect, shiny);
		const stack = stacks.get(key);
		if (stack) {
			stack.count += 1;
		} else if (item) {
			stacks.set(key, { count: 1, effect, item, shiny });
		}
	}
	const listed = pageDefs([...stacks.values()], filters);
	return filters.mode === "group"
		? listed.length
		: listed.reduce((sum, { count }) => sum + count, 0);
}

/**
 * `base` narrowed by the filters above, and the counts of the page's filters
 * with these among them. `base` already leaves out the presents the viewer may
 * not look into, so nothing here tells what is inside one.
 */
export async function copyFilters(
	base: Match,
	input: PageFilters
): Promise<{
	facets: (
		owned: readonly Owned[],
		presents: number
	) => Promise<InventoryFacets>;
	match: Match;
}> {
	const [broken, genders] = await Promise.all([
		brokenPart(base, input),
		petGenders(base, input),
	]);
	const and = [...broken, ...genders.and];
	const { facets, match } = await keptMaps<Match>(
		{ ...base, ...(and.length > 0 ? { $and: and } : {}) },
		input
	);
	return {
		facets: async (owned, presents) => {
			const [counted, broke, pets] = await Promise.all([
				facets(owned, presents),
				countBroken(match, owned, input),
				genders.count(owned),
			]);
			return {
				...counted,
				...(broke > 0 ? { broken: broke } : {}),
				...(pets ? { genders: pets } : {}),
			};
		},
		match,
	};
}
