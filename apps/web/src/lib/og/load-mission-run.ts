/**
 * The share card of one finished MvM run (#1893): its map's picture, the
 * mission, the time and the team. Null when there is no such run.
 */
import type { MissionRunDetail } from "@hype/contracts/mission-runs";

import { modeCover } from "@/components/servers/modes";
import { prettyMap } from "@/components/servers/rotation-model";
import { missionTime, teamLabel } from "@/components/stats/mission-times";

import type { DetailCardModel } from "./detail-card";
import { cardRead } from "./read";
import { formatCount } from "./text";

const RUN_ID = /^[a-f\d]{24}$/i;

export async function loadMissionRun(
	id: string | undefined
): Promise<DetailCardModel | null> {
	if (!(id && RUN_ID.test(id))) {
		return null;
	}
	const run = await cardRead<MissionRunDetail>(
		`/api/stats/leaderboards/missions/runs/${id}`
	);
	if (!run?.mission) {
		return null;
	}
	const { exact, mission, seconds, teamSize, waves } = run;
	const info = await cardRead<{ thumbnailUrl?: string | null }>(
		`/api/servers/maps/info/${encodeURIComponent(mission.map)}`
	);
	const map = prettyMap(mission.map);
	return {
		alt: `A finished run of ${mission.name}, a Mann vs. Machine mission on ${map}, on Titan.`,
		art: { kind: "cover", src: info?.thumbnailUrl || modeCover("mvm") },
		facts: [
			...(seconds === null
				? []
				: [{ label: "Time", value: missionTime(seconds, exact) }]),
			{ label: "Team", value: teamLabel(teamSize) },
			...(waves
				? [
						{
							label: waves === 1 ? "Wave" : "Waves",
							value: formatCount(waves),
						},
					]
				: []),
		],
		kind: "MvM run",
		text: map,
		title: mission.name,
	};
}
