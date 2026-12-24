// The `map-adds` job (titantf/titan#1489): works off the adds staff started
// (./staff), one at a time, and keeps the state of each step for them. The
// steps build on each other, so an add stops at the first one that waits or
// fails and goes on from there on the next run. After MAX_ATTEMPTS failures,
// or one only staff can fix, it stops until they press Retry.
import {
	MAP_ADD_STEP_LABEL,
	MAP_ADD_STEPS,
	type MapAddState,
	type MapAddStepId,
} from "@hype/contracts/staff-map-adds";
import { MapAddModel, type MapAddRow } from "@hype/db";

import type { JobContext } from "../../../jobs/types";
import { errorMessage, isDomainError } from "../../../lib/errors";
import { MapAddRefused, MapAddWait } from "./errors";
import { removeParts } from "./parts";
import {
	type MapAddRun,
	type MapAddStepRun,
	Stopped,
	Superseded,
} from "./step";
import { checkStep, fetchStep } from "./step-files";
import { poolsStep, recordStep } from "./step-pools";
import { serversStep } from "./step-servers";
import { storeStep } from "./step-store";

const BATCH = 25;
const MAX_ATTEMPTS = 5;
const MESSAGE_MAX = 400;
const SERVER_FAULT = 500;

const STEPS: Record<MapAddStepId, MapAddStepRun> = {
	check: checkStep,
	fetch: fetchStep,
	pools: poolsStep,
	record: recordStep,
	servers: serversStep,
	store: storeStep,
};

type JobNotes = Pick<JobContext, "alert" | "log" | "signal">;

export const isSettled = (state: MapAddState): boolean =>
	state === "done" || state === "skipped";

function runOf(row: MapAddRow, signal: AbortSignal): MapAddRun {
	const mine = { _id: row._id, requestedAt: row.requestedAt };
	const run: MapAddRun = {
		async mayGoOn() {
			if (signal.aborted) {
				throw new Stopped();
			}
			if (!(await MapAddModel.exists(mine))) {
				throw new Superseded();
			}
		},
		row,
		async save(set) {
			const next = await MapAddModel.findOneAndUpdate(
				mine,
				{ $set: set },
				{ returnDocument: "after" }
			).lean<MapAddRow>();
			if (!next) {
				throw new Superseded();
			}
			run.row = next;
		},
		signal,
	};
	return run;
}

interface Outcome {
	message: string;
	/** Only staff can fix it. */
	refused: boolean;
	state: MapAddState;
}

async function attempt(run: MapAddRun, step: MapAddStepRun): Promise<Outcome> {
	try {
		return { ...(await step(run)), refused: false };
	} catch (error) {
		if (error instanceof Superseded || error instanceof Stopped) {
			throw error;
		}
		const message = errorMessage(error).slice(0, MESSAGE_MAX);
		if (error instanceof MapAddWait) {
			return { message, refused: false, state: "waiting" };
		}
		// A pool or mission service that says no says it again next time.
		const refused =
			error instanceof MapAddRefused ||
			(isDomainError(error) && error.status < SERVER_FAULT);
		return { message, refused, state: "failed" };
	}
}

const saveStep = (
	run: MapAddRun,
	id: MapAddStepId,
	{ message, state }: Pick<Outcome, "message" | "state">
): Promise<void> =>
	run.save({ [`steps.${id}`]: { at: new Date(), message, state } });

type RowResult = "finished" | "gaveUp" | "open";

/** The steps that are left, up to the first one that does not get done. */
async function workOff(first: MapAddRow, notes: JobNotes): Promise<RowResult> {
	const run = runOf(first, notes.signal);
	let last: (Outcome & { id: MapAddStepId }) | null = null;
	for (const id of MAP_ADD_STEPS) {
		const before = run.row.steps[id];
		if (isSettled(before.state)) {
			continue;
		}
		if (before.state !== "waiting") {
			// biome-ignore lint/performance/noAwaitInLoops: the steps build on each other
			await saveStep(run, id, { message: "", state: "running" });
		}
		const outcome = await attempt(run, STEPS[id]);
		await saveStep(run, id, outcome);
		last = { ...outcome, id };
		if (!isSettled(outcome.state)) {
			break;
		}
		if (id === "pools") {
			await dropParts(run, notes);
		}
	}
	const finished = MAP_ADD_STEPS.every((id) =>
		isSettled(run.row.steps[id].state)
	);
	const failed = last?.state === "failed" ? last : null;
	const attempts = run.row.attempts + (failed ? 1 : 0);
	const gaveUp =
		failed !== null && (failed.refused || attempts >= MAX_ATTEMPTS);
	await run.save({
		attempts: finished ? 0 : attempts,
		checkedAt: new Date(),
		open: !(finished || gaveUp),
	});
	if (finished) {
		return "finished";
	}
	if (failed && gaveUp) {
		await notes.alert(
			"map-add-failed",
			"A map staff added is not on the game servers yet: Servers, Add maps shows the step, with Retry.",
			{
				id: String(first._id),
				map: first.map,
				problem: `${MAP_ADD_STEP_LABEL[failed.id]}: ${failed.message}`,
			}
		);
		return "gaveUp";
	}
	return "open";
}

/** No later step reads the files. What stays, the bucket deletes after a week. */
async function dropParts(run: MapAddRun, notes: JobNotes): Promise<void> {
	try {
		await removeParts(String(run.row._id), run.row.files);
	} catch (error) {
		notes.log("parts of a map were not deleted", {
			error: errorMessage(error),
			id: String(run.row._id),
		});
	}
}

export async function runMapAdds(notes: JobNotes) {
	const rows = await MapAddModel.find({ open: true })
		.sort({ checkedAt: 1 })
		.limit(BATCH)
		.lean<MapAddRow[]>();
	const counts = { finished: 0, gaveUp: 0, open: 0, superseded: 0 };
	for (const row of rows) {
		if (notes.signal.aborted) {
			break;
		}
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one map at a time (memory)
			counts[await workOff(row, notes)] += 1;
		} catch (error) {
			if (error instanceof Stopped) {
				break;
			}
			if (!(error instanceof Superseded)) {
				throw error;
			}
			counts.superseded += 1;
		}
	}
	return counts;
}
