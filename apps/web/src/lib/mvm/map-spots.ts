// Where robots and tanks come from on Valve's maps (#1618), by the names the
// maps give these places. Every map has its own, so a piece made for any map
// is set to the open mission's map when it is added.

import type { STOCK_MVM_MAPS, Wave, WaveSpawn } from "./mission";

interface MapSpots {
	/** Where most robots come from: all of these for one squad. */
	robots: readonly string[];
	/** Where a tank can start; none on a map without a way for tanks. */
	tanks: readonly string[];
}

const USUAL: MapSpots = { robots: ["spawnbot"], tanks: ["boss_path_1"] };

const MAP_SPOTS: Readonly<Record<(typeof STOCK_MVM_MAPS)[number], MapSpots>> = {
	mvm_bigrock: { ...USUAL, tanks: ["boss_path_a1", "boss_path_1"] },
	mvm_coaltown: { ...USUAL, tanks: ["boss_path_a1"] },
	mvm_decoy: { ...USUAL, tanks: ["boss_path_b1", "boss_path_a1"] },
	mvm_ghost_town: { ...USUAL, tanks: ["boss_path_1", "boss_path_a1"] },
	// One for each gate: the map turns on the one the robots have.
	mvm_mannhattan: {
		robots: ["spawnbot_main0", "spawnbot_main1", "spawnbot_main2"],
		tanks: [],
	},
	mvm_mannworks: { ...USUAL, tanks: ["boss_path_1", "boss_path2_1"] },
	mvm_rottenburg: { ...USUAL, tanks: ["tank_path_a_10", "tank_path_b_10"] },
};

/** The places of a map; the usual names for one that is not Valve's. */
export function spotsOf(map: string): MapSpots {
	const name = map.trim().toLowerCase();
	return name in MAP_SPOTS ? MAP_SPOTS[name as keyof typeof MAP_SPOTS] : USUAL;
}

export const hasTankPath = (map: string): boolean =>
	spotsOf(map).tanks.length > 0;

/** Whether these are the usual places, which this map does not have. */
const isMissing = (
	names: readonly string[],
	usual: readonly string[],
	own: readonly string[]
) =>
	names.length === usual.length &&
	names.every((name, i) => name.trim().toLowerCase() === usual[i]) &&
	!usual.every((name) => own.includes(name));

/** The squad with the usual places changed to those the map has instead. */
export function placeSpawn(spawn: WaveSpawn, map: string): WaveSpawn {
	const { robots, tanks } = spotsOf(map);
	const { spawner } = spawn;
	const [path] = tanks;
	const where = isMissing(spawn.where, USUAL.robots, robots)
		? [...robots]
		: spawn.where;
	return path &&
		spawner?.kind === "tank" &&
		isMissing([spawner.startNode], USUAL.tanks, tanks)
		? { ...spawn, spawner: { ...spawner, startNode: path }, where }
		: { ...spawn, where };
}

export const placeWave = (wave: Wave, map: string): Wave => ({
	...wave,
	spawns: wave.spawns.map((spawn) => placeSpawn(spawn, map)),
});
