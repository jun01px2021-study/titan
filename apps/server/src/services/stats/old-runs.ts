// The mission of the MvM runs from before the ranked rules (#1443). Their rows
// have no map or mission of their own, only the game they were played in. The
// waves of that game name a mission of the stock catalogue, or none at all.
// Run by the hourly job `mvm-star-times`; it finds nothing once every run is
// done. The board lists them apart, without a rank (./mission-times).
import {
	type mongoose,
	NovusMapModel,
	NovusMissionCompletionModel,
	NovusMissionModel,
	NovusWaveModel,
} from "@hype/db";

import type { SavedAs } from "./mission-records";

type Id = mongoose.Types.ObjectId;

/** Rows looked at in one go, and how often in one run of the job. */
const BATCH = 500;
const BATCHES = 40;

/** A run without a mission, that was not looked at before. */
const NAMELESS = { map: null, unranked: null } as const;

/** The mission of each game whose waves all name the same one. */
async function missionsOf(games: Id[]): Promise<Map<string, SavedAs>> {
	const played = await NovusWaveModel.aggregate<{ _id: Id; missions: Id[] }>([
		{
			$match: { missionId: { $type: "objectId" }, sessionId: { $in: games } },
		},
		{ $group: { _id: "$sessionId", missions: { $addToSet: "$missionId" } } },
	]);
	const single = played.filter(({ missions }) => missions.length === 1);
	const known = await NovusMissionModel.find(
		{ _id: { $in: single.flatMap((game) => game.missions) } },
		{ mapId: 1, popfile: 1 }
	).lean();
	const maps = await NovusMapModel.find(
		{ _id: { $in: known.flatMap(({ mapId }) => mapId ?? []) } },
		{ name: 1 }
	).lean();
	const names = new Map(maps.map((map) => [String(map._id), map.name]));
	const saved = new Map<string, SavedAs>();
	for (const { _id, mapId, popfile } of known) {
		const map = names.get(String(mapId));
		if (map) {
			saved.set(String(_id), {
				map,
				popfile: popfile ? `${map}_${popfile}` : "",
			});
		}
	}
	return new Map(
		single.flatMap((game) => {
			const mission = saved.get(String(game.missions[0]));
			return mission ? [[String(game._id), mission] as const] : [];
		})
	);
}

/**
 * Saves the mission of old runs on their rows. A run whose mission nobody
 * knows gets an empty map, so it is not looked at again.
 */
export async function nameOldRuns(): Promise<{ named: number }> {
	let named = 0;
	for (let batch = 0; batch < BATCHES; batch += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: one batch after the other, off the request path
		const rows = await NovusMissionCompletionModel.find(NAMELESS, {
			sessionId: 1,
		})
			.limit(BATCH)
			.lean();
		if (rows.length === 0) {
			break;
		}
		const missions = await missionsOf(
			rows.flatMap(({ sessionId }) => (sessionId ? [sessionId] : []))
		);
		await NovusMissionCompletionModel.bulkWrite(
			rows.map(({ _id, sessionId }) => ({
				updateOne: {
					filter: { _id },
					update: {
						$set: missions.get(String(sessionId)) ?? { map: "" },
					},
				},
			})),
			{ ordered: false }
		);
		named += rows.filter(({ sessionId }) =>
			missions.has(String(sessionId))
		).length;
	}
	return { named };
}
