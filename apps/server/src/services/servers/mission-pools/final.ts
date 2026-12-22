// The final mission list of one server for staff (titantf/titan#1488): every
// mission with the pool layer it comes from, the maps that fall back to their
// installed missions, and what will not play. The rules: ./resolve.
import {
	type FinalMission,
	MISSION_ORIGINS,
	type MissionWarning,
	type ServerMissionList,
} from "@hype/contracts/staff-mission-pools";
import { GameServerModel, MapPoolModel, MapPoolServerModel } from "@hype/db";

import { notFound } from "../../../lib/errors";
import { templateOfServer } from "../templates/lookup";
import { poolOf } from "../templates/resolve";
import { allMissionPools, allMissions, layersOf } from "./lookup";
import { finalMissions } from "./resolve";

const mapOf = (mission: FinalMission) => mission.map.toLowerCase();

export async function serverMissionList(
	serverId: string
): Promise<ServerMissionList> {
	const [server, link, template, pools, known] = await Promise.all([
		GameServerModel.exists({ _id: serverId }),
		MapPoolServerModel.findOne({ serverId }).select("poolId").lean(),
		templateOfServer(serverId),
		allMissionPools(),
		allMissions(),
	]);
	if (!server) {
		throw notFound("This server is no longer in the registry");
	}
	const mapPoolId = poolOf(link?.poolId, template);
	const mapPool = mapPoolId
		? await MapPoolModel.findById(mapPoolId).select("maps.map").lean()
		: null;
	const maps = mapPool
		? [...new Set(mapPool.maps.map((entry) => entry.map.toLowerCase()))]
		: null;
	const missions = finalMissions(
		known,
		layersOf(pools, serverId, template ? String(template._id) : null)
	);
	return {
		maps,
		missions,
		nothingOn: mapsWithNothingOn(missions),
		serverId,
		warnings: maps ? notPlayed(missions, new Set(maps)) : [],
	};
}

/** Maps whose every mission is off: ./resolve lets them play all of theirs. */
export function mapsWithNothingOn(missions: readonly FinalMission[]): string[] {
	const on = new Set(missions.filter((m) => m.on).map(mapOf));
	return [...new Set(missions.map(mapOf))].filter((map) => !on.has(map));
}

/**
 * Missions somebody switched on for this server or its template, on a map that
 * is not in its map pool. The pool for all has the maps of every server, so
 * those are no mistake.
 */
export function notPlayed(
	missions: readonly FinalMission[],
	maps: ReadonlySet<string>
): MissionWarning[] {
	const own = MISSION_ORIGINS.indexOf("template");
	const lost = new Map<string, string[]>();
	for (const mission of missions) {
		const map = mapOf(mission);
		if (
			mission.on &&
			MISSION_ORIGINS.indexOf(mission.origin) >= own &&
			!maps.has(map)
		) {
			lost.set(map, [...(lost.get(map) ?? []), mission.name]);
		}
	}
	return [...lost].map(([map, names]) => ({
		kind: "map",
		map,
		text: `${map} is not in the map pool of this server, so it does not play ${names.join(", ")}`,
	}));
}
