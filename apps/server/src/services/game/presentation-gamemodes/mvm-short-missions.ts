// Missions too short for rewards (#1993): which ones they are. The limit and what
// they still pay are MVM_SHORT_MISSION in @hype/game-contract, the rule is
// `isShortMission` there. It reads the robots of the mission file that the game
// servers sent (`NovusStarTimes.load`), never the time of a run. A mission
// without them pays as any other.
import { type mongoose, NovusStarTimesModel } from "@hype/db";
import { isShortMission, type MvmLoad } from "@hype/game-contract";

import { missionId, type SavedAs } from "../../stats/mission-records";

interface Sent extends SavedAs {
	load: MvmLoad;
	teamSize: number;
	x1000: boolean;
}

const READABLE = { load: { $type: "object" } } as const;
const SENT = {
	_id: 0,
	load: 1,
	map: 1,
	popfile: 1,
	teamSize: 1,
	x1000: 1,
} as const;

/** The ids (`missionId`) of every mission that is too short. */
export async function shortMissions(): Promise<Set<string>> {
	const rows = await NovusStarTimesModel.find(READABLE, SENT).lean<Sent[]>();
	const missions = new Map<string, Sent[]>();
	for (const row of rows) {
		const id = missionId(row);
		missions.set(id, [...(missions.get(id) ?? []), row]);
	}
	return new Set(
		[...missions].filter(([, sent]) => isShortMission(sent)).map(([id]) => id)
	);
}

/** Whether one mission is; `load` is what a server says of it right now. */
export async function isTooShort(
	mission: Omit<Sent, "load">,
	load?: MvmLoad,
	session?: mongoose.ClientSession
): Promise<boolean> {
	const { popfile, teamSize, x1000 } = mission;
	const id = missionId(mission);
	const rows = await NovusStarTimesModel.find({ ...READABLE, popfile }, SENT)
		.session(session ?? null)
		.lean<Sent[]>();
	return isShortMission([
		...rows.filter((row) => missionId(row) === id),
		...(load ? [{ load, teamSize, x1000 }] : []),
	]);
}
