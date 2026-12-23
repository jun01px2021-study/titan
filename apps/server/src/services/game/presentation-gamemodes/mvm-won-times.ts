// A mission's time is that of its won waves, without lost tries and breaks
// (#1443, #1483). Runs saved before that rule have the full run as `time`; this
// works them out again. Run by the hourly job `mvm-star-times` before anything
// reads the clears. It finds nothing once every run is done.
import {
	type mongoose,
	NovusMissionCompletionModel,
	NovusStarTimesModel,
	NovusWaveModel,
} from "@hype/db";

import { logEvent } from "../../../lib/request-log";

interface OldRun {
	_id: mongoose.Types.ObjectId;
	map: string;
	popfile: string;
	/** Rows of the run, one per player. */
	rows: number;
	waves?: number;
}

/** The won waves of a run added up, or null when one of them was not saved. */
async function wonSeconds(run: OldRun): Promise<number | null> {
	const waves = await NovusWaveModel.aggregate<{ time: number }>([
		{ $match: { sessionId: run._id, success: true } },
		{ $group: { _id: "$wave", time: { $min: "$time" } } },
	]);
	const seconds = waves.reduce((sum, wave) => sum + wave.time, 0);
	return run.waves && waves.length === run.waves && seconds > 0
		? seconds
		: null;
}

/**
 * Gives every saved run the time of its won waves. A ranked run whose waves
 * were not all saved loses its place on the boards (no `unranked` value, like
 * the runs from before the ranked rules). Changed runs are rated again, and the
 * star times from the clears start over: they came from the longer times.
 */
export async function retimeRuns(): Promise<{
	offBoards: number;
	retimed: number;
}> {
	const { modifiedCount } = await NovusMissionCompletionModel.updateMany(
		{ $expr: { $ne: ["$time", "$fightTime"] }, fightTime: { $gt: 0 } },
		[{ $set: { time: "$fightTime" } }, { $unset: "starTimes" }],
		{ updatePipeline: true }
	);
	const result = { offBoards: 0, retimed: modifiedCount };
	const old = await NovusMissionCompletionModel.aggregate<OldRun>([
		{
			$match: {
				$or: [{ fightTime: { $exists: false } }, { fightTime: { $lte: 0 } }],
				sessionId: { $type: "objectId" },
				unranked: "",
			},
		},
		{
			$group: {
				_id: "$sessionId",
				map: { $first: "$map" },
				popfile: { $first: "$popfile" },
				rows: { $sum: 1 },
				waves: { $first: "$waves" },
			},
		},
	]);
	for (const run of old) {
		// biome-ignore lint/performance/noAwaitInLoops: a handful of old runs, off the request path
		const seconds = await wonSeconds(run);
		await NovusMissionCompletionModel.updateMany(
			{ sessionId: run._id, unranked: "" },
			seconds === null
				? { $unset: { unranked: 1 } }
				: {
						$set: { fightTime: seconds, time: seconds },
						$unset: { starTimes: 1 },
					}
		);
		if (seconds === null) {
			result.offBoards += run.rows;
			logEvent("info", {
				action: "mvm.run_off_boards",
				map: run.map,
				popfile: run.popfile,
				sessionId: String(run._id),
			});
		} else {
			result.retimed += run.rows;
		}
	}
	if (result.retimed + result.offBoards > 0) {
		await NovusStarTimesModel.updateMany(
			{},
			{ $set: { clears: 0, day: "", times: [] } }
		);
	}
	return result;
}
