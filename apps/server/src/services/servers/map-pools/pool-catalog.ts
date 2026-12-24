// What the map pool editor can pick from: the map library, titan's own missions
// of each Mann vs. Machine map, and what a map lacks to be played
// (titantf/titan#690): a mission, or its navigation mesh.
import { isMvmMap, type MapPoolCatalog } from "@hype/contracts/staff-map-pools";
import {
	MapAddModel,
	type MapAddRow,
	NewMapModel,
	ServerMissionLoadModel,
} from "@hype/db";

import { allMissions } from "../mission-pools/lookup";
import { POOL_MISSIONS } from "./catalog";

const lower = (map: string) => map.toLowerCase();
const sorted = (names: Iterable<string>) => [...new Set(names)].toSorted();

type UploadFiles = Pick<MapAddRow, "files" | "map">;

/** Uploaded MvM maps none of whose uploads had a .nav file. */
export function uploadedWithoutNav(uploads: readonly UploadFiles[]): string[] {
	const withNav = new Set(
		uploads
			.filter(({ files }) => files.some(({ kind }) => kind === "nav"))
			.map(({ map }) => lower(map))
	);
	return uploads
		.map(({ map }) => lower(map))
		.filter((map) => isMvmMap(map) && !withNav.has(map));
}

/**
 * MvM maps without a .nav file: a server said so when it last played the map,
 * or staff uploaded it without one. A Workshop map is left to the servers'
 * word: its mesh can be inside the .bsp, and nobody chose its files here.
 */
async function mapsWithoutNav(): Promise<string[]> {
	const [loads, uploads] = await Promise.all([
		ServerMissionLoadModel.find()
			.select("noNav")
			.lean<{ noNav?: string[] }[]>(),
		MapAddModel.find({ source: "upload", "steps.store.state": "done" })
			.select("files.kind map")
			.lean<UploadFiles[]>(),
	]);
	return sorted([
		...loads.flatMap(({ noNav }) => noNav ?? []),
		...uploadedWithoutNav(uploads),
	]);
}

/** Lower-case map name to how many missions it has. */
function countByMap(missions: readonly { map: string }[]) {
	const counts: Record<string, number> = {};
	for (const { map } of missions) {
		const key = lower(map);
		counts[key] = (counts[key] ?? 0) + 1;
	}
	return counts;
}

export async function poolCatalog(): Promise<MapPoolCatalog> {
	const [names, missions, noNav] = await Promise.all([
		NewMapModel.distinct("map"),
		allMissions(),
		mapsWithoutNav(),
	]);
	return {
		library: names.toSorted((a, b) => a.localeCompare(b)),
		missionCounts: countByMap(missions),
		missions: POOL_MISSIONS,
		noNav,
	};
}
