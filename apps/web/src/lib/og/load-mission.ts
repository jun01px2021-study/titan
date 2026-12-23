/**
 * The share card of a mission's records (#1443): its map's picture, its name
 * and its fastest time. Null when the API knows no such mission.
 */
import type { MissionTimesBoard } from "@hype/contracts/mission-times";

import { modeCover } from "@/components/servers/modes";
import { prettyMap } from "@/components/servers/rotation-model";
import { bestTime } from "@/components/stats/mission-times";

import type { DetailCardModel } from "./detail-card";
import { cardRead } from "./read";
import { formatCount } from "./text";

export async function loadMission(
	segment: string | undefined
): Promise<DetailCardModel | null> {
	let id: string;
	try {
		id = decodeURIComponent(segment ?? "");
	} catch {
		return null;
	}
	if (!id) {
		return null;
	}
	const board = await cardRead<MissionTimesBoard>(
		`/api/stats/leaderboards/missions/board?mission=${encodeURIComponent(id)}`
	);
	if (!board?.mission) {
		return null;
	}
	const { map, name, runs, waves } = board.mission;
	const info = await cardRead<{ thumbnailUrl?: string | null }>(
		`/api/servers/maps/info/${encodeURIComponent(map)}`
	);
	const best = bestTime(board.mission);
	const facts: { label: string; value: string }[] = [];
	if (best) {
		facts.push({ label: "Best time", value: best });
	}
	if (runs > 0) {
		facts.push({
			label: runs === 1 ? "Ranked run" : "Ranked runs",
			value: formatCount(runs),
		});
	}
	if (waves) {
		facts.push({
			label: waves === 1 ? "Wave" : "Waves",
			value: formatCount(waves),
		});
	}
	return {
		alt: `The fastest teams on ${name}, a Mann vs. Machine mission on ${prettyMap(map)}, on Titan.`,
		art: { kind: "cover", src: info?.thumbnailUrl || modeCover("mvm") },
		facts,
		kind: "MvM records",
		text: prettyMap(map),
		title: name,
	};
}
