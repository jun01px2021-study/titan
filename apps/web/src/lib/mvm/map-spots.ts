// Where robots and tanks come from on Valve's maps (#1618), by the names the
// maps give these places, read from every mission Valve has for them. Every
// map has its own, so what is made for one map is moved to the places of
// another when it goes there.

import type {
	Mission,
	MissionEntry,
	STOCK_MVM_MAPS,
	Wave,
	WaveSpawn,
} from "./mission";

interface MapSpots {
	/** Every place a robot can come from. */
	points: readonly string[];
	/** Where most robots come from: all of these for one squad. */
	robots: readonly string[];
	/** Where a tank can start; none on a map without a way for tanks. */
	tanks: readonly string[];
}

const SNIPERS = "spawnbot_mission_sniper";
const SPIES = "spawnbot_mission_spy";

/** By the names most mappers give them. */
const USUAL: MapSpots = {
	points: [
		"spawnbot",
		"spawnbot_left",
		"spawnbot_right",
		"spawnbot_flank",
		"spawnbot_giant",
		"spawnbot_invasion",
		"spawnbot_lower",
		"spawnbot_upper",
		SNIPERS,
		SPIES,
		"spawnbot_mission_sentrybuster",
	],
	robots: ["spawnbot"],
	tanks: ["boss_path_1"],
};

const spots = (
	tanks: readonly string[],
	...more: readonly string[]
): MapSpots => ({
	points: ["spawnbot", ...more, SNIPERS, SPIES],
	robots: ["spawnbot"],
	tanks,
});

const MAP_SPOTS: Readonly<Record<(typeof STOCK_MVM_MAPS)[number], MapSpots>> = {
	mvm_bigrock: spots(["boss_path_a1", "boss_path_1"], "spawnbot_giant"),
	mvm_coaltown: spots(["boss_path_a1"], "spawnbot_giant", "spawnbot_invasion"),
	mvm_decoy: spots(
		["boss_path_b1", "boss_path_a1"],
		"spawnbot_left",
		"spawnbot_right",
		"spawnbot_invasion",
		"spawnbot_single_flag"
	),
	mvm_ghost_town: spots(
		["boss_path_1", "boss_path_a1"],
		"spawnbot_giant",
		"spawnbot_invasion",
		"spawnbot_scattered"
	),
	// One for each gate: the map turns on the one the robots have.
	mvm_mannhattan: {
		points: [
			"spawnbot_main0",
			"spawnbot_main1",
			"spawnbot_main2",
			"spawnbot_main0_squad",
			"spawnbot_main1_slow",
			"spawnbot_main2_giants",
			"spawnbot_upper0",
			"spawnbot_upper1",
			"spawnbot_upper2",
			"spawnbot_mission_sniper0",
			"spawnbot_mission_sniper1",
			SPIES,
		],
		robots: ["spawnbot_main0", "spawnbot_main1", "spawnbot_main2"],
		tanks: [],
	},
	mvm_mannworks: spots(
		["boss_path_1", "boss_path2_1"],
		"spawnbot_left",
		"spawnbot_right",
		"spawnbot_lower"
	),
	mvm_rottenburg: spots(
		["tank_path_a_10", "tank_path_b_10"],
		"flankers",
		"spawnbot_chief",
		"spawnbot_mission_sentry_buster"
	),
};

/** Every start of a tank path Valve's maps have. */
const PATHS: ReadonlySet<string> = new Set(
	[USUAL, ...Object.values(MAP_SPOTS)].flatMap(({ tanks }) => tanks)
);

const nameOf = (name: string) => name.trim().toLowerCase();

/** The places of a map; the usual names for one that is not Valve's. */
export function spotsOf(map: string): MapSpots {
	const name = nameOf(map);
	return name in MAP_SPOTS ? MAP_SPOTS[name as keyof typeof MAP_SPOTS] : USUAL;
}

export const hasTankPath = (map: string): boolean =>
	spotsOf(map).tanks.length > 0;

/** The places of another map for one of this map, or the name as it is. */
function placesFor(name: string, from: MapSpots, to: MapSpots) {
	const old = nameOf(name);
	const known = from.points.includes(old) || USUAL.points.includes(old);
	if (!known || to.points.includes(old)) {
		return [name];
	}
	const near =
		old === "spawnbot"
			? []
			: to.points.filter(
					(point) =>
						point !== "spawnbot" &&
						(point.startsWith(old) || old.startsWith(point))
				);
	return near.length > 0 ? near : to.robots;
}

const movePlaces = (
	where: readonly string[],
	from: MapSpots,
	to: MapSpots
): string[] => [...new Set(where.flatMap((name) => placesFor(name, from, to)))];

/**
 * The squad with the places of one map changed to those of another. A name
 * neither map is known for was typed in, and stays.
 */
export function moveSpawn(
	spawn: WaveSpawn,
	fromMap: string,
	toMap: string
): WaveSpawn {
	const from = spotsOf(fromMap);
	const to = spotsOf(toMap);
	if (from === to) {
		return spawn;
	}
	const { spawner } = spawn;
	const where = movePlaces(spawn.where, from, to);
	const [path] = to.tanks;
	if (!path || spawner?.kind !== "tank") {
		return { ...spawn, where };
	}
	const old = nameOf(spawner.startNode);
	return PATHS.has(old) && !to.tanks.includes(old)
		? { ...spawn, spawner: { ...spawner, startNode: path }, where }
		: { ...spawn, where };
}

/** The squad with the usual places changed to those the map has instead. */
export const placeSpawn = (spawn: WaveSpawn, map: string): WaveSpawn =>
	moveSpawn(spawn, "", map);

export const moveWave = (wave: Wave, from: string, to: string): Wave => ({
	...wave,
	spawns: wave.spawns.map((spawn) => moveSpawn(spawn, from, to)),
});

export const placeWave = (wave: Wave, map: string): Wave =>
	moveWave(wave, "", map);

export const moveEntry = (
	entry: MissionEntry,
	from: string,
	to: string
): MissionEntry => ({
	...entry,
	where: movePlaces(entry.where, spotsOf(from), spotsOf(to)),
});

/** The support mission with the usual places changed to those the map has. */
export const placeEntry = (entry: MissionEntry, map: string): MissionEntry =>
	moveEntry(entry, "", map);

/** The mission on another map, everything in it at that map's own places. */
export function moveMission(mission: Mission, map: string): Mission {
	return {
		...mission,
		map,
		missions: mission.missions.map((entry) =>
			moveEntry(entry, mission.map, map)
		),
		waves: mission.waves.map((wave) => moveWave(wave, mission.map, map)),
	};
}
