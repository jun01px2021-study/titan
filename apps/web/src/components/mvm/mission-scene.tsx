"use client";

// What every card of the Mission Maker reads about the mission as a whole
// (#1303): its checks, the templates its robots can use and the spawn points
// it names, so a card far down needs no long line of props.

import { createContext, useContext, useMemo } from "react";

import type { KvNode } from "@/lib/mvm/keyvalues";
import type { Mission } from "@/lib/mvm/mission";
import { type Check, checkMission } from "@/lib/mvm/mission-checks";

/** The spawn points most maps have, by the name mappers give them. */
const USUAL_POINTS = [
	"spawnbot",
	"spawnbot_left",
	"spawnbot_right",
	"spawnbot_flank",
	"spawnbot_giant",
	"spawnbot_invasion",
	"spawnbot_lower",
	"spawnbot_upper",
	"spawnbot_mission_sniper",
	"spawnbot_mission_spy",
	"spawnbot_mission_sentrybuster",
] as const;

interface MissionScene {
	checks: readonly Check[];
	spawnPoints: readonly string[];
	templates: readonly KvNode[];
}

const Scene = createContext<MissionScene>({
	checks: [],
	spawnPoints: USUAL_POINTS,
	templates: [],
});

export const MissionSceneProvider = Scene.Provider;

export const useMissionScene = () => useContext(Scene);

export function useSceneOf(mission: Mission): MissionScene {
	return useMemo(() => {
		const named = [
			...mission.waves.flatMap((wave) => wave.spawns),
			...mission.missions,
		].flatMap(({ where }) => where);
		return {
			checks: checkMission(mission),
			spawnPoints: [...new Set([...USUAL_POINTS, ...named])],
			templates: mission.templates,
		};
	}, [mission]);
}
