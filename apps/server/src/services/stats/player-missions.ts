// The best MvM times of one player (#1443), for their profile: one for each
// mission and group, from the ranked runs only (./mission-records).
import {
	missionTimeGroup,
	type PlayerMissionTime,
	type PlayerMissionTimes,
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
	_id: SavedAs & { extended: boolean; x1000: boolean };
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
					_id: {
						extended: { $eq: ["$extendedUpgrades", true] },
						map: "$map",
						popfile: "$popfile",
						x1000: "$x1000",
					},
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
		const { extended, x1000 } = _id;
		const group = missionTimeGroup(x1000, extended);
		const key = `${mission?.id}:${group.best}`;
		if (!mission || best.has(key)) {
			continue;
		}
		best.set(key, {
			completedAt: completedAt.toISOString(),
			extended,
			id: mission.id,
			map: mission.map,
			name: mission.name,
			record: seconds <= (mission[group.best] ?? seconds),
			seconds,
			...(typeof stars === "number" ? { stars } : {}),
			...(typeof teamSize === "number" ? { teamSize } : {}),
			x1000,
		});
	}
	const items = [...best.values()].sort(
		(a, b) =>
			Number(b.record) - Number(a.record) ||
			b.completedAt.localeCompare(a.completedAt)
	);
	return { items: items.slice(0, PLAYER_MISSION_TIMES), total: items.length };
}
