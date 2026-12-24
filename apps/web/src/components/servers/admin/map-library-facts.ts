// What staff see of a map in the library next to its picture
// (titantf/titan#690): its missions, what it lacks, and where it is played.
import {
	isMvmMap,
	type MapPoolCatalog,
	type MapPoolUsage,
	type PoolMapFlag,
	poolMapFlags,
} from "@hype/contracts/staff-map-pools";

import { countLabel } from "@/lib/format";

export interface MapFacts {
	flags: PoolMapFlag[];
	/** "3 missions"; null for a map that has none by its kind. */
	missions: string | null;
	pools: { id: string; name: string }[];
	/** "4 servers"; null while no server plays a pool with the map. */
	servers: string | null;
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
		const missions = Object.hasOwn(catalog.missionCounts, key)
			? (catalog.missionCounts[key] ?? 0)
			: 0;
		return {
			flags: poolMapFlags(catalog, map),
			missions:
				isMvmMap(map) && missions > 0 ? countLabel(missions, "mission") : null,
			pools: pools.map(({ id, name }) => ({ id, name })),
			servers: servers > 0 ? countLabel(servers, "server") : null,
		};
	};
}
