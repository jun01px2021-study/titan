// titan's own missions of each Mann vs. Machine map (./missions.json, written by
// `bun run game:missions` from the popfiles in game/). What the map pool editor
// can pick from: ./pool-catalog.ts.
import {
	type MapPoolCatalog,
	MISSION_TIERS,
	type MissionTier,
	type PoolMap,
	type PoolMission,
} from "@hype/contracts/staff-map-pools";

import table from "./missions.json";
import { missionNow } from "./renames";

const isTier = (value: string): value is MissionTier =>
	(MISSION_TIERS as readonly string[]).includes(value);

/** One map of the table: `name|tier|waves|label; name|tier|waves|label`. */
export function parseMissions(row: string): PoolMission[] {
	return row.split("; ").map((cell) => {
		const [name = "", tier = "", waves = "", label = ""] = cell.split("|");
		return {
			label,
			name,
			tier: isTier(tier) ? tier : "other",
			waves: Number(waves) || 0,
		};
	});
}

/** Lower-case map name to its missions, easiest first. */
export const POOL_MISSIONS: MapPoolCatalog["missions"] = Object.fromEntries(
	Object.entries(table).map(([map, row]) => [map, parseMissions(row)])
);

/**
 * The maps as they are stored: switched-off missions that exist, spelled as
 * their popfile, each once. A popfile that has left the repo drops out here;
 * one saved under its old name (titantf/titan#1151) is the mission under its
 * name now.
 */
export const withKnownMissions = (maps: readonly PoolMap[]): PoolMap[] =>
	maps.map(({ group, map, offMissions }) => {
		const off = new Set(
			offMissions.map((name) => missionNow(name).toLowerCase())
		);
		const known = POOL_MISSIONS[map.toLowerCase()] ?? [];
		return {
			// Pools saved before groups came have none.
			group: group ?? "",
			map,
			offMissions: known
				.filter((mission) => off.has(mission.name.toLowerCase()))
				.map((mission) => mission.name),
		};
	});
