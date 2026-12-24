// The unsaved state of the map pool editor: what staff changed on the page
// before they press Save. Pure, so every edit is covered by a test.
import {
	fullCategory,
	fullPoolMap,
	multimodProblem,
} from "@hype/contracts/multimod-pool";
import {
	isPoolMap,
	type MapPool,
	type MapPoolCatalog,
	POOL_NAME_MAX,
	type PoolCategory,
	type PoolMap,
	type PoolType,
	poolEntryKey,
	poolMapsProblem,
} from "@hype/contracts/staff-map-pools";

export interface PoolDraft {
	/** Multi-Mod only, in the order of the vote. */
	categories: PoolCategory[];
	description: string;
	maps: PoolMap[];
	name: string;
	type: PoolType;
}

export const draftOf = ({
	categories,
	description,
	maps,
	name,
	type,
}: MapPool): PoolDraft => ({
	categories: categories ?? [],
	description,
	maps,
	name,
	type: type ?? "rotation",
});

const mapText = (maps: readonly PoolMap[]) =>
	JSON.stringify(
		maps
			.map(fullPoolMap)
			.map((m) => ({ ...m, offMissions: m.offMissions.toSorted() }))
	);
const sameMaps = (a: readonly PoolMap[], b: readonly PoolMap[]) =>
	mapText(a) === mapText(b);

const categoryText = (categories: readonly PoolCategory[]) =>
	JSON.stringify(categories.map(fullCategory));

/**
 * The maps and categories to send. A field that is left out of a map keeps its
 * saved value, so a Multi-Mod pool, and a change of kind, name every one.
 */
function contentChanges(
	draft: PoolDraft,
	saved: PoolDraft
): Partial<PoolDraft> {
	const categories = draft.categories.map(fullCategory);
	if (draft.type !== saved.type) {
		return { categories, maps: draft.maps.map(fullPoolMap), type: draft.type };
	}
	const moved = !sameMaps(draft.maps, saved.maps);
	if (draft.type === "rotation") {
		return moved ? { maps: draft.maps } : {};
	}
	return {
		...(categoryText(draft.categories) === categoryText(saved.categories)
			? {}
			: { categories }),
		...(moved ? { maps: draft.maps.map(fullPoolMap) } : {}),
	};
}

/** The fields to send: only what differs from the saved pool. */
export function draftChanges(
	draft: PoolDraft,
	saved: PoolDraft
): Partial<PoolDraft> {
	const name = draft.name.trim();
	const description = draft.description.trim();
	return {
		...(name === saved.name ? {} : { name }),
		...(description === saved.description ? {} : { description }),
		...contentChanges(draft, saved),
	};
}

/** Put the item at `from` at place `to`; the others close the gap. */
export function moveItem<T>(
	items: readonly T[],
	from: number,
	to: number
): T[] {
	const next = [...items];
	if (from < 0 || from >= next.length) {
		return next;
	}
	const [moved] = next.splice(from, 1) as [T];
	next.splice(Math.max(0, Math.min(to, next.length)), 0, moved);
	return next;
}

const keyOf = (map: string) => map.toLowerCase();

/**
 * Add maps with their group at the end, with every mission on. A map
 * already in that group is skipped.
 */
export function addEntries(
	maps: readonly PoolMap[],
	entries: readonly { group: string; map: string }[]
): PoolMap[] {
	const seen = new Set(maps.map(poolEntryKey));
	const added: PoolMap[] = [];
	for (const { group, map } of entries) {
		const key = poolEntryKey({ group, map });
		if (isPoolMap(map) && !seen.has(key)) {
			seen.add(key);
			added.push({ group, map, offMissions: [] });
		}
	}
	return [...maps, ...added];
}

/** Add maps (no group) at the end, with every mission on. */
export const addMaps = (
	maps: readonly PoolMap[],
	names: readonly string[]
): PoolMap[] =>
	addEntries(
		maps,
		names.map((map) => ({ group: "", map }))
	);

/** `key` is the entry's `poolEntryKey`. */
export const removeMap = (maps: readonly PoolMap[], key: string): PoolMap[] =>
	maps.filter((m) => poolEntryKey(m) !== key);

/** Switch one or more missions of an entry (by `poolEntryKey`) on or off. */
export function switchMissions(
	maps: readonly PoolMap[],
	key: string,
	missions: readonly string[],
	on: boolean
): PoolMap[] {
	const names = new Set(missions.map(keyOf));
	return maps.map((entry) => {
		if (poolEntryKey(entry) !== key) {
			return entry;
		}
		const rest = entry.offMissions.filter((m) => !names.has(keyOf(m)));
		return { ...entry, offMissions: on ? rest : [...rest, ...missions] };
	});
}

/**
 * Maps to pick from that are not in the pool yet: the map library plus every
 * map with known missions, A to Z.
 */
export function mapsToAdd(
	catalog: Pick<MapPoolCatalog, "library" | "missions">,
	maps: readonly PoolMap[]
): string[] {
	const seen = new Set(maps.map((m) => keyOf(m.map)));
	const found: string[] = [];
	for (const map of [...catalog.library, ...Object.keys(catalog.missions)]) {
		if (isPoolMap(map) && !seen.has(keyOf(map))) {
			seen.add(keyOf(map));
			found.push(map);
		}
	}
	return found.toSorted((a, b) => a.localeCompare(b));
}

/** Why the draft cannot be saved, in words; null when it can. */
export function draftProblem(
	draft: PoolDraft,
	missions: MapPoolCatalog["missions"],
	/** The saved pool: maps that did not change are not in the way of a save. */
	saved?: PoolDraft
): string | null {
	const name = draft.name.trim();
	if (!name) {
		return "Give the pool a name.";
	}
	if (name.length > POOL_NAME_MAX) {
		return `A name has at most ${POOL_NAME_MAX} characters.`;
	}
	if (saved && Object.keys(contentChanges(draft, saved)).length === 0) {
		return null;
	}
	const problem =
		poolMapsProblem(draft.maps, missions) ??
		(draft.type === "multimod"
			? multimodProblem(draft.categories, draft.maps)
			: null);
	return problem ? `${problem}.` : null;
}
