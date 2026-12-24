// The unsaved state of the map pool editor: what staff changed on the page
// before they press Save. Pure, so every edit is covered by a test.
import {
	isPoolMap,
	type MapPool,
	type MapPoolCatalog,
	POOL_NAME_MAX,
	type PoolMap,
	poolEntryKey,
	poolMapsProblem,
} from "@hype/contracts/staff-map-pools";

export interface PoolDraft {
	description: string;
	maps: PoolMap[];
	name: string;
}

export const draftOf = ({ description, maps, name }: MapPool): PoolDraft => ({
	description,
	maps,
	name,
});

const sameMaps = (a: readonly PoolMap[], b: readonly PoolMap[]) =>
	JSON.stringify(a.map((m) => [m.group, m.map, m.offMissions.toSorted()])) ===
	JSON.stringify(b.map((m) => [m.group, m.map, m.offMissions.toSorted()]));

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
		...(sameMaps(draft.maps, saved.maps) ? {} : { maps: draft.maps }),
	};
}

/** Put the map at `from` at place `to`; the others close the gap. */
export function moveMap(
	maps: readonly PoolMap[],
	from: number,
	to: number
): PoolMap[] {
	const next = [...maps];
	const [moved] = next.splice(from, 1);
	if (!moved) {
		return next;
	}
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
	missions: MapPoolCatalog["missions"]
): string | null {
	const name = draft.name.trim();
	if (!name) {
		return "Give the pool a name.";
	}
	if (name.length > POOL_NAME_MAX) {
		return `A name has at most ${POOL_NAME_MAX} characters.`;
	}
	const problem = poolMapsProblem(draft.maps, missions);
	return problem ? `${problem}.` : null;
}
