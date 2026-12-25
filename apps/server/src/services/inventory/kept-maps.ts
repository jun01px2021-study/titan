// The map a kept weapon dropped on, as a filter of the inventory (#1652). A
// map is chosen, counted and shared in a link by its readable name; its file
// name stays on the server. The page's other filters work per definition
// (./page-filters.ts), this one per copy, so it narrows the copies first.
import type {
	InventoryFacet,
	InventoryFacets,
} from "@hype/contracts/inventory";
import { InventoryItemModel } from "@hype/db";
import { KEPT_WEAPON_ITEM_TYPE } from "@hype/game-contract";

import { type CatalogItem, storeCatalog } from "./catalog-cache";
import { oid } from "./owned-counts";
import { type PageFilters, pageDefs, pageFacets } from "./page-filters";
import { stackKey } from "./unusual-stacks";
import { mapView } from "./weapon-from";

type Owned = Parameters<typeof pageFacets>[0][number];

/** A copy with a map, as read. */
interface KeptRow {
	itemId: unknown;
	shiny?: boolean | null;
	unusual?: number | null;
	weapon?: { from?: { map?: string | null } | null } | null;
	wrap?: { by?: unknown } | null;
}

/** A copy with a map: its item and the map's file and readable names. */
interface Kept {
	itemId: string;
	raw: string;
	shiny: boolean;
	title: string;
	unusual: number | null;
	wrapped: boolean;
}

/** A weapon kept from an MvM robot or giant. */
export const isKept = (item: CatalogItem): boolean =>
	item.type === KEPT_WEAPON_ITEM_TYPE;

/** The ids of every kept weapon in the catalogue. */
export const keptItemIds = async (): Promise<string[]> =>
	[...(await storeCatalog()).values()].filter(isKept).map((item) => item.id);

/** The copies of these items that `base` finds and that have a map. */
async function readKept(
	base: Record<string, unknown>,
	itemIds: readonly string[]
): Promise<Kept[]> {
	if (itemIds.length === 0) {
		return [];
	}
	const filter: Record<string, unknown> = {
		...base,
		itemId: { $in: itemIds.map(oid) },
		"weapon.from.map": { $gt: "" },
	};
	const rows = await InventoryItemModel.find(filter, {
		itemId: 1,
		shiny: 1,
		unusual: 1,
		"weapon.from.map": 1,
		"wrap.by": 1,
	}).lean<KeptRow[]>();
	const files = [...new Set(rows.map((row) => row.weapon?.from?.map ?? ""))];
	const views = await Promise.all(files.map(mapView));
	const titles = new Map(files.map((raw, i) => [raw, views[i]?.title ?? ""]));
	return rows.map(({ itemId, shiny, unusual, weapon, wrap }) => {
		const raw = weapon?.from?.map ?? "";
		return {
			itemId: String(itemId),
			raw,
			shiny: shiny === true,
			title: titles.get(raw) ?? "",
			unusual: unusual && unusual > 0 ? unusual : null,
			wrapped: Boolean(wrap?.by),
		};
	});
}

/** How many rows the page would list for each map, with the other filters on. */
function countMaps(
	kept: readonly Kept[],
	items: ReadonlyMap<string, CatalogItem>,
	filters: PageFilters
): InventoryFacet[] {
	const entries = new Map<string, Owned & { title: string }>();
	for (const { itemId, shiny, title, unusual, wrapped } of kept) {
		const item = items.get(itemId);
		if (!item) {
			continue;
		}
		const key = `${title}|${stackKey(itemId, unusual, shiny)}|${wrapped}`;
		const entry = entries.get(key);
		if (entry) {
			entry.count += 1;
		} else {
			entries.set(key, {
				count: 1,
				effect: unusual,
				item,
				shiny,
				title,
				...(wrapped ? { wrapped: {} } : {}),
			});
		}
	}
	const counts = new Map<string, number>();
	for (const { count, title } of pageDefs([...entries.values()], filters)) {
		// Grouped, the copies of an entry are one row.
		const rows = filters.mode === "group" ? 1 : count;
		counts.set(title, (counts.get(title) ?? 0) + rows);
	}
	return [...counts]
		.map(([value, count]) => ({ count, value }))
		.sort((a, b) => a.value.localeCompare(b.value));
}

/**
 * `base` narrowed to the kept weapons of the map asked for, and the counts of
 * the page's filters with the maps among them. `base` already leaves out the
 * presents the viewer may not look into, so no map tells what is inside one.
 */
export async function keptMaps<M extends Record<string, unknown>>(
	base: M,
	input: PageFilters
): Promise<{
	facets: (
		owned: readonly Owned[],
		presents: number
	) => Promise<InventoryFacets>;
	match: M;
}> {
	const wanted = input.map?.trim().toLowerCase();
	let kept: Kept[] | null = null;
	let match = base;
	if (wanted) {
		const ids = await keptItemIds();
		kept = await readKept(base, ids);
		const files = kept
			.filter(({ title }) => title.toLowerCase() === wanted)
			.map(({ raw }) => raw);
		match = {
			...base,
			itemId: { $in: ids.map(oid) },
			// None for a map without a weapon: the page is empty then.
			"weapon.from.map": { $in: [...new Set(files)] },
		};
	}
	return {
		facets: async (owned, presents) => {
			const ids = owned.flatMap(({ item }) => (isKept(item) ? [item.id] : []));
			const rows = kept ?? (await readKept(base, [...new Set(ids)]));
			const maps =
				rows.length > 0 ? countMaps(rows, await storeCatalog(), input) : [];
			return {
				...pageFacets(owned, input, presents),
				...(maps.length > 0 ? { maps } : {}),
			};
		},
		match,
	};
}
