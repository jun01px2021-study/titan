// The best MvM times of one player (#1443), for their profile: one for each
// mission and difficulty, from the ranked runs only (./mission-records).
import type {
	PlayerMissionTime,
	PlayerMissionTimes,
} from "@hype/contracts/mission-times";
import { NovusMissionCompletionModel } from "@hype/db";

import {
	missionId,
	missionRecords,
	RANKED,
	type SavedAs,
} from "./mission-records";

/** Times on a profile. */
export const PLAYER_MISSION_TIMES = 12;

interface BestRow {
	_id: SavedAs & { x1000: boolean };
	completedAt: Date;
	seconds: number;
	stars: unknown;
	teamSize: unknown;
}

/** The player's times: records first, then the newest. */
export async function playerMissionTimes(
	steamId: string
): Promise<PlayerMissionTimes> {
	const [rows, records] = await Promise.all([
		NovusMissionCompletionModel.aggregate<BestRow>([
			{ $match: { ...RANKED, map: { $gt: "" }, steamId } },
			{ $sort: { time: 1, completedAt: 1, _id: 1 } },
			{
				$group: {
					_id: { map: "$map", popfile: "$popfile", x1000: "$x1000" },
					completedAt: { $first: "$completedAt" },
					seconds: { $first: "$time" },
					stars: { $first: "$stars" },
					teamSize: { $first: "$teamSize" },
				},
			},
		]),
		missionRecords(),
	]);
	const best = new Map<string, PlayerMissionTime>();
	// A mission saved under two names is one mission.
	for (const row of rows.toSorted((a, b) => a.seconds - b.seconds)) {
		const { _id, completedAt, seconds, stars, teamSize } = row;
		const mission = records.get(missionId(_id));
		const key = `${mission?.id}:${_id.x1000}`;
		if (!mission || best.has(key)) {
			continue;
		}
		const fastest = _id.x1000 ? mission.x1000BestSeconds : mission.bestSeconds;
		best.set(key, {
			completedAt: completedAt.toISOString(),
			id: mission.id,
			map: mission.map,
			name: mission.name,
			record: seconds <= (fastest ?? seconds),
			seconds,
			...(typeof stars === "number" ? { stars } : {}),
			...(typeof teamSize === "number" ? { teamSize } : {}),
			x1000: _id.x1000,
		});
	}
	const items = [...best.values()].sort(
		(a, b) =>
			Number(b.record) - Number(a.record) ||
			b.completedAt.localeCompare(a.completedAt)
	);
	return { items: items.slice(0, PLAYER_MISSION_TIMES), total: items.length };
}
