// What the map pool editor can pick from: the map library, titan's own missions
// of each Mann vs. Machine map, the size and game mode of maps, and what a map
// lacks to be played (titantf/titan#690): a mission, or its navigation mesh.
import { isMapMode, type MapMode } from "@hype/contracts/maps-limits";
import { isMvmMap, type MapPoolCatalog } from "@hype/contracts/staff-map-pools";
import {
	MapAddModel,
	type MapAddRow,
	MapEntryModel,
	NewMapModel,
	ServerMissionLoadModel,
} from "@hype/db";

import { allMissions } from "../mission-pools/lookup";
import { POOL_MISSIONS } from "./catalog";

const lower = (map: string) => map.toLowerCase();
const sorted = (names: Iterable<string>) => [...new Set(names)].toSorted();

interface UploadFiles {
	files: readonly Partial<MapAddRow["files"][number]>[];
	map: string;
}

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
 * The bytes of each map's .bsp, by lower-case name. A map added more than once
 * has the size of the last one, so `adds` is oldest first.
 */
export function mapSizes(adds: readonly UploadFiles[]): Record<string, number> {
	const sizes = new Map<string, number>();
	for (const { files, map } of adds) {
		const size = files.find(({ kind }) => kind === "bsp")?.size ?? 0;
		if (size > 0) {
			sizes.set(lower(map), size);
		}
	}
	return Object.fromEntries(sizes);
}

/** Sizes of the maps that went to FastDL through the panel. */
async function knownSizes(): Promise<Record<string, number>> {
	return mapSizes(
		await MapAddModel.find({ "steps.store.state": "done" })
			.sort({ createdAt: 1 })
			.select("files.kind files.size map")
			.lean<UploadFiles[]>()
	);
}

/** The game modes staff set on a map's page, by lower-case name. */
async function modesSetByStaff(): Promise<Record<string, MapMode>> {
	const entries = await MapEntryModel.find({
		modeOverride: { $nin: [null, ""] },
	})
		.select("modeOverride name")
		.lean<{ modeOverride?: string | null; name: string }[]>();
	return Object.fromEntries(
		entries.flatMap(({ modeOverride, name }): [string, MapMode][] => {
			const mode = modeOverride ?? "";
			return isMapMode(mode) ? [[lower(name), mode]] : [];
		})
	);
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
	const [names, missions, modes, noNav, sizes] = await Promise.all([
		NewMapModel.distinct("map"),
		allMissions(),
		modesSetByStaff(),
		mapsWithoutNav(),
		knownSizes(),
	]);
	return {
		library: names.toSorted((a, b) => a.localeCompare(b)),
		missionCounts: countByMap(missions),
		missions: POOL_MISSIONS,
		modes,
		noNav,
		sizes,
	};
}
