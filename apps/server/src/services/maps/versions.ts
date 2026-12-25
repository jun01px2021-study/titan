// The versions of a map (titantf/titan#424, #1988): one entry of the list for
// all of them, and the versions on the map's page with their own numbers.
import type { MapListItem, MapSummary, MapVersion } from "@hype/contracts/maps";
import type { MapVersionOf } from "@hype/contracts/maps-versions";

import type { Arrivals } from "./arrivals";
import { mapKey } from "./keys";
import { EMPTY_RATING, type RatingTotals, ratingTotals } from "./rating";

/** The versions of one map, the current one first. */
export type MapFamily = MapVersionOf<MapSummary>[];

/** Numbers of every version, by lower-case BSP name. */
export interface VersionNumbers {
	/** Player-seconds, all time. */
	allTime: ReadonlyMap<string, number>;
	arrivals: Arrivals;
	/** Player-seconds, this week. */
	week: ReadonlyMap<string, number>;
}

/** The ratings of all versions as one. */
function familyRating(maps: readonly MapSummary[]): RatingTotals {
	const rated = maps.filter(({ rating }) => rating.count > 0);
	const [only] = rated;
	if (rated.length < 2) {
		return only?.rating ?? EMPTY_RATING;
	}
	const sum = (value: (map: MapSummary) => number) =>
		rated.reduce((total, map) => total + value(map), 0);
	return ratingTotals({
		count: sum(({ rating }) => rating.count),
		distribution: EMPTY_RATING.distribution.map((_, at) =>
			sum(({ rating }) => rating.distribution[at] ?? 0)
		),
		sum: sum(({ rating }) => Math.round(rating.average * rating.count)),
	});
}

/**
 * The list's entry of a map: its current version, with the cover and the
 * creators of the next version that has them when it has none itself. Play,
 * players and ratings count every version. A player of two versions cannot be
 * told apart here, so the most players at once and the unique players are the
 * highest of one version.
 */
export function familyItem(
	family: MapFamily,
	{ allTime, arrivals, week }: VersionNumbers
): MapListItem | null {
	const [current] = family;
	if (!current) {
		return null;
	}
	const maps = family.map(({ map }) => map);
	const sum = (value: (map: MapSummary) => number) =>
		maps.reduce((total, map) => total + value(map), 0);
	const highest = (value: (map: MapSummary) => number) =>
		Math.max(...maps.map(value));
	const cameAt = ({ addedAt, name }: MapSummary) =>
		arrivals.get(mapKey(name)) ?? addedAt;
	const currentAt = cameAt(current.map);
	const isUpdate =
		currentAt !== null &&
		family.some(
			({ map, state }) =>
				state === "old" && (cameAt(map) ?? currentAt) < currentAt
		);
	return {
		...current.map,
		addedAt:
			maps
				.map(cameAt)
				.filter((at) => at !== null)
				.sort()[0] ?? null,
		allTimeSeconds: sum(({ name }) => allTime.get(mapKey(name)) ?? 0),
		cover: maps.find(({ cover }) => cover)?.cover ?? null,
		creators: maps.find(({ creators }) => creators.length > 0)?.creators ?? [],
		last30: {
			peakPlayers: highest(({ last30 }) => last30.peakPlayers),
			secondsPlayed: sum(({ last30 }) => last30.secondsPlayed),
			uniquePlayers: highest(({ last30 }) => last30.uniquePlayers),
		},
		playersNow: sum(({ playersNow }) => playersNow),
		rating: familyRating(maps),
		serversNow: sum(({ serversNow }) => serversNow),
		updatedAt: isUpdate ? currentAt : null,
		versions:
			family.length > 1
				? family.map(({ map, state, version }) => ({
						name: map.name,
						state,
						version,
					}))
				: [],
		weekSeconds: sum(({ name }) => week.get(mapKey(name)) ?? 0),
	};
}

/** The versions as the map page shows them; none for a map with only one. */
export function versionRows(
	family: MapFamily,
	allTime: VersionNumbers["allTime"]
): MapVersion[] {
	if (family.length < 2) {
		return [];
	}
	return family.map(({ map, state, version }) => ({
		name: map.name,
		rating: { average: map.rating.average, count: map.rating.count },
		rotationServers: map.rotationServers,
		secondsPlayed: allTime.get(mapKey(map.name)) ?? 0,
		state,
		version,
	}));
}
