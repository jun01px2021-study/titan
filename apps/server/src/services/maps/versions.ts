// The versions of a map (titantf/titan#424, #1988): one entry of the list for
// all of them, and the versions on the map's page with their own numbers.
import type { MapListItem, MapSummary, MapVersion } from "@hype/contracts/maps";
import type { MapVersionOf } from "@hype/contracts/maps-versions";

import { aggregateSamples } from "../stats/samples";
import { SERVER_STAT_SLOT_MS } from "../stats/server-stat";
import { mapKey } from "./keys";
import { mapSpellings } from "./list-stats";

/** The versions of one map, the current one first. */
export type MapFamily = MapVersionOf<MapSummary>[];

const SLOT_SECONDS = SERVER_STAT_SLOT_MS / 1000;

/**
 * The list's entry of a map: its current version, with the cover, the
 * creators and the date (for the newest-first order) of the next version that
 * has them when it has none itself.
 */
export function familyItem(family: MapFamily): MapListItem | null {
	const [current] = family;
	if (!current) {
		return null;
	}
	const maps = family.map(({ map }) => map);
	return {
		...current.map,
		addedAt: maps.find(({ addedAt }) => addedAt)?.addedAt ?? null,
		cover: maps.find(({ cover }) => cover)?.cover ?? null,
		creators: maps.find(({ creators }) => creators.length > 0)?.creators ?? [],
		versions:
			family.length > 1
				? family.map(({ map, state, version }) => ({
						name: map.name,
						state,
						version,
					}))
				: [],
	};
}

/** Player-seconds of each named map, all time, by lower-case BSP name. */
async function allTimeSeconds(
	names: readonly string[]
): Promise<Map<string, number>> {
	const rows = await aggregateSamples<{ _id: string; humans: number }>(
		{ map: { $in: mapSpellings(names) } },
		[
			{
				$group: {
					_id: { $toLower: "$map" },
					humans: { $sum: "$humansPosSum" },
				},
			},
		]
	);
	return new Map(rows.map((row) => [row._id, row.humans * SLOT_SECONDS]));
}

/** The versions as the map page shows them; none for a map with only one. */
export async function versionRows(family: MapFamily): Promise<MapVersion[]> {
	if (family.length < 2) {
		return [];
	}
	const seconds = await allTimeSeconds(family.map(({ map }) => map.name));
	return family.map(({ map, state, version }) => ({
		name: map.name,
		rating: { average: map.rating.average, count: map.rating.count },
		rotationServers: map.rotationServers,
		secondsPlayed: seconds.get(mapKey(map.name)) ?? 0,
		state,
		version,
	}));
}
