// What staff see of a map in the library next to its picture
// (titantf/titan#690): its game mode and size, its missions, what it lacks, and
// where it is played.
import { MAP_MODE_LABEL, modeOfMap } from "@hype/contracts/maps-limits";
import {
	isMvmMap,
	type MapPoolCatalog,
	type MapPoolUsage,
	type PoolMapFlag,
	poolMapFlags,
} from "@hype/contracts/staff-map-pools";

import { countLabel, formatBytes } from "@/lib/format";

export interface MapFacts {
	flags: PoolMapFlag[];
	/**
	 * "King of the Hill, 42 MiB"; without what nobody knows, null when that is
	 * both. The size is known for maps that were added in the panel.
	 */
	kind: string | null;
	/** "3 missions"; null for a map that has none by its kind. */
	missions: string | null;
	pools: { id: string; name: string }[];
	/** "4 servers"; null while no server plays a pool with the map. */
	servers: string | null;
}

/** What a table by lower-case map name has for this one. */
const factOf = <T>(
	/** Missing while the API is still the release before this one. */
	table: Record<string, T> | undefined,
	key: string
): T | undefined =>
	table && Object.hasOwn(table, key) ? table[key] : undefined;

function kindOf(catalog: MapPoolCatalog, key: string): string | null {
	const mode = factOf(catalog.modes, key) ?? modeOfMap(key);
	const size = factOf(catalog.sizes, key);
	return (
		[
			mode === "other" ? "" : MAP_MODE_LABEL[mode],
			size ? formatBytes(size) : "",
		]
			.filter(Boolean)
			.join(", ") || null
	);
}

/** A look-up by map name, whatever its case. */
export function mapFacts(
	catalog: MapPoolCatalog,
	usage: readonly MapPoolUsage[]
): (map: string) => MapFacts {
	const poolsOf = new Map<string, MapPoolUsage[]>();
	for (const pool of usage) {
		for (const map of pool.maps) {
			const pools = poolsOf.get(map);
			if (pools) {
				pools.push(pool);
			} else {
				poolsOf.set(map, [pool]);
			}
		}
	}
	return (map) => {
		const key = map.toLowerCase();
		const pools = poolsOf.get(key) ?? [];
		// A server plays one pool at most, so nobody is counted twice.
		const servers = pools.reduce((sum, pool) => sum + pool.servers, 0);
		const missions = factOf(catalog.missionCounts, key) ?? 0;
		return {
			flags: poolMapFlags(catalog, map),
			kind: kindOf(catalog, key),
			missions:
				isMvmMap(map) && missions > 0 ? countLabel(missions, "mission") : null,
			pools: pools.map(({ id, name }) => ({ id, name })),
			servers: servers > 0 ? countLabel(servers, "server") : null,
		};
	};
}
