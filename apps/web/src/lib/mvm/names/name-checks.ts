// Names of map places the mission's map does not have (#919): a squad from a
// spawn point that is not there never comes, a tank without its path does not
// drive. Only for maps whose names are listed; another version of a map can
// have other ones.

import type { Mission, MissionEntry, WaveSpawn } from "../mission";
import {
	type Check,
	checkAt,
	entryWhere,
	spawnWhere,
	type Where,
} from "../mission-checks";
import { ownNames } from "./own";

/** The names of one map in lower case; null where they are not known. */
export interface MapPlaces {
	paths: ReadonlySet<string> | null;
	points: ReadonlySet<string> | null;
}

const NOT_KNOWN: MapPlaces = { paths: null, points: null };

/** Words the game itself has for where robots come from. */
const GAME_POINTS: ReadonlySet<string> = new Set([
	"ahead",
	"anywhere",
	"behind",
]);

const nameOf = (name: string) => name.trim().toLowerCase();

/** The names of a map in a list of maps, each a line with spaces between. */
function namesOn(
	map: string,
	lists: Readonly<Record<string, string>>
): ReadonlySet<string> | null {
	const line = Object.hasOwn(lists, map) ? lists[map] : undefined;
	const names = line?.toLowerCase().split(" ").filter(Boolean) ?? [];
	return names.length > 0 ? new Set(names) : null;
}

/** What titan.tf knows of the map with exactly this name. */
export async function loadMapPlaces(map: string): Promise<MapPlaces> {
	const name = nameOf(map);
	if (!name) {
		return NOT_KNOWN;
	}
	const [spawns, objects] = await Promise.all([
		import("./map-spawns.json"),
		import("./map-objects.json"),
	]);
	return {
		paths: namesOn(name, objects.default.paths),
		points: namesOn(name, spawns.default),
	};
}

const missingFrom = (
	names: readonly string[],
	...known: readonly ReadonlySet<string>[]
): string[] => {
	const missing = names
		.map((name) => name.trim())
		.filter((name) => name && !known.some((set) => set.has(nameOf(name))));
	return [...new Set(missing)];
};

/** A warning for every place of the mission that its map does not have. */
export function placeChecks(
	mission: Mission,
	{ paths, points }: MapPlaces
): Check[] {
	const map = mission.map.trim();
	const pointChecks = (
		{ spawner, where }: Pick<MissionEntry | WaveSpawn, "spawner" | "where">,
		at: Where
	): Check[] => {
		if (!(points && spawner) || spawner.kind === "tank") {
			return [];
		}
		const made = ownNames(mission, "spawnpoint").defined;
		return missingFrom(where, points, made, GAME_POINTS).map((name) =>
			checkAt(
				at,
				"warning",
				`${map} has no spawn point ${name}, so nobody comes from there`,
				// A support mission shows its checks above its settings.
				at.spawnId ? { field: "where" } : {}
			)
		);
	};
	const pathChecks = ({ spawner }: WaveSpawn, at: Where): Check[] => {
		if (!paths || spawner?.kind !== "tank") {
			return [];
		}
		const made = ownNames(mission, "path").defined;
		return missingFrom([spawner.startNode], paths, made).map((name) =>
			checkAt(
				at,
				"warning",
				`${map} has no tank path point ${name}, so the tank has no way to drive`
			)
		);
	};
	return [
		...mission.waves.flatMap((wave, w) =>
			wave.spawns.flatMap((spawn) => {
				const at = spawnWhere(w, wave, spawn);
				return [...pointChecks(spawn, at), ...pathChecks(spawn, at)];
			})
		),
		...mission.missions.flatMap((entry, m) =>
			pointChecks(entry, entryWhere(m, entry))
		),
	];
}
