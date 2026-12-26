// Whether a map pool can take the map of the week (titantf/titan#377), and in
// words for staff why not.
import { heldMap, heldMapMessage } from "@hype/contracts/held-maps";
import {
	MAP_MODE_LABEL,
	type MapMode,
	modeOfMap,
} from "@hype/contracts/maps-limits";
import {
	type MapPoolCatalog,
	POOL_MAP_FLAG_TEXTS,
	POOL_MAPS_MAX,
	type PoolMap,
	poolMapFlags,
} from "@hype/contracts/staff-map-pools";

import type { FileState } from "./files";

/** Names listed before "and 3 more". */
const NAMES_SHOWN = 5;

export interface PoolServerName {
	id: string;
	name: string;
}

const prefixOf = (map: string): string =>
	map.slice(0, map.indexOf("_") + 1).toLowerCase();

/**
 * Kinds of map a mode name does not tell: "other" is anything, and each zombie
 * plugin (Super Zombie Fortress, Zombie Mod) plays maps of its own prefix only.
 */
const byPrefix = (mode: MapMode): boolean =>
	mode === "other" || mode === "zombies";

/** A pool supports a mode when it has a map of it already. */
function playsKindOf(maps: readonly PoolMap[], map: string): boolean {
	const mode = modeOfMap(map);
	return maps.some((entry) =>
		byPrefix(mode)
			? prefixOf(entry.map) === prefixOf(map)
			: modeOfMap(entry.map) === mode
	);
}

/** Why the pool itself does not take the map; null when it does. */
export function poolRefusal(
	map: string,
	maps: readonly PoolMap[],
	catalog: Pick<MapPoolCatalog, "missionCounts" | "noNav">
): string | null {
	const held = heldMap(map);
	if (held) {
		return heldMapMessage(held);
	}
	if (maps.length === 0) {
		return "The pool is empty, so its servers play their own map list.";
	}
	if (!playsKindOf(maps, map)) {
		const mode = modeOfMap(map);
		return byPrefix(mode)
			? "It has no maps of this kind."
			: `It has no ${MAP_MODE_LABEL[mode]} maps.`;
	}
	const [flag] = poolMapFlags(catalog, map);
	if (flag) {
		return POOL_MAP_FLAG_TEXTS[flag];
	}
	return maps.length >= POOL_MAPS_MAX ? "The pool is full." : null;
}

const REFUSALS: readonly [Exclude<FileState, "has">, string][] = [
	["missing", "No map file on"],
	["offline", "Offline, so nobody knows if it has the file"],
	["waiting", "Asked if it has the file, no answer yet"],
];

/**
 * Why the servers of the pool keep the map out; null when each one has the
 * file. They share the pool, so one server without it is enough.
 */
export function fileRefusal(
	servers: readonly PoolServerName[],
	files: ReadonlyMap<string, FileState>
): string | null {
	const parts = REFUSALS.flatMap(([state, text]) => {
		const names = servers
			.filter(({ id }) => (files.get(id) ?? "waiting") === state)
			.map(({ name }) => name);
		const more = names.length - NAMES_SHOWN;
		const shown = names.slice(0, NAMES_SHOWN).join(", ");
		return names.length > 0
			? [`${text}: ${shown}${more > 0 ? ` and ${more} more` : ""}.`]
			: [];
	});
	return parts.length > 0 ? parts.join(" ") : null;
}
