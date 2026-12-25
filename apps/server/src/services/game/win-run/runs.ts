// Win runs (#213): the player's side. Start a run, end it, look at it. The
// website routes and the in-game menu both come through here.
import {
	utcWeek,
	utcWeekResetsAt,
	utcWeekStart,
} from "@hype/contracts/utc-day";
import { WIN_RUN } from "@hype/contracts/win-run";
import type {
	WinRunEnded,
	WinRunSummary,
	WinRunView,
} from "@hype/contracts/win-run-api";
import { mongoose, WinRunModel } from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";

import { runSiteAction } from "../core/site-ctx";
import type { ObjectId } from "../core/types";
import { runActive, runNotFound, weekDone } from "./errors";
import { endRun, type RunRow } from "./settle";

export interface WinRunPlayer {
	steamId: string;
	userId: ObjectId;
}

/** Starting and ending a run, on the website and in the game together. */
export const WIN_RUN_WRITE_LIMIT = {
	key: "winRun.write",
	max: 20,
	windowMs: 60_000,
} as const;

/** Runs that are over the page shows. */
const LAST_RUNS = 5;

const viewOf = (run: RunRow): WinRunView => ({
	end: run.end,
	endedAt: run.endedAt?.toISOString() ?? null,
	games: run.games.map(({ at, kind, map, won }) => ({
		at: at.toISOString(),
		kind,
		map,
		won,
	})),
	id: String(run._id),
	losses: run.losses,
	paid: run.paid
		? { chest: run.paid.chest, gems: run.paid.gems, xp: run.paid.xp }
		: null,
	startedAt: run.startedAt.toISOString(),
	wins: run.wins,
});

/**
 * Runs that count for this week: those that began in it, and one of last week
 * that ended in it. So no week pays more than `runsPerWeek` runs.
 */
const runsOfWeek = (userId: ObjectId, now: Date): Promise<number> => {
	const from = utcWeekStart(now);
	return WinRunModel.countDocuments({
		$or: [{ startedAt: { $gte: from } }, { endedAt: { $gte: from } }],
		userId,
	}).exec();
};

export async function winRunSummary(
	{ userId }: WinRunPlayer,
	now = new Date()
): Promise<WinRunSummary> {
	const [run, last, used] = await Promise.all([
		WinRunModel.findOne({ active: true, userId }).lean<RunRow>(),
		WinRunModel.find({ active: false, userId })
			.sort({ endedAt: -1 })
			.limit(LAST_RUNS)
			.lean<RunRow[]>(),
		runsOfWeek(userId, now),
	]);
	return {
		last: last.map(viewOf),
		run: run ? viewOf(run) : null,
		week: {
			left: Math.max(0, WIN_RUN.runsPerWeek - used),
			resetsAt: utcWeekResetsAt(now).toISOString(),
		},
	};
}

/** Starts a run: one at a time, `runsPerWeek` a week, free. */
export async function startWinRun(
	player: WinRunPlayer,
	now = new Date()
): Promise<WinRunSummary> {
	const { steamId, userId } = player;
	if (await WinRunModel.exists({ active: true, userId })) {
		throw runActive();
	}
	const used = await runsOfWeek(userId, now);
	if (used >= WIN_RUN.runsPerWeek) {
		throw weekDone();
	}
	try {
		await WinRunModel.create({
			number: used + 1,
			startedAt: now,
			steamId,
			userId,
			week: utcWeek(now),
		});
	} catch (error) {
		// Two starts at once: the other one won, and its run is the one to play.
		if (isDuplicateKeyError(error)) {
			throw runActive();
		}
		throw error;
	}
	return await winRunSummary(player, now);
}

/**
 * Ends the player's own run and pays what its wins are worth. A run that is
 * over already is left as it is, so asking twice pays once.
 */
export async function endWinRun(
	player: WinRunPlayer,
	runId: string,
	now = new Date()
): Promise<WinRunEnded> {
	const { userId } = player;
	const _id = new mongoose.Types.ObjectId(runId);
	const ended = await runSiteAction(
		{
			ledgerRef: { id: _id, type: "WinRun" },
			now,
			type: "site.winRun.end",
			userId,
		},
		async (ctx) => {
			const run = await WinRunModel.findOne({ _id, userId }, null, {
				session: ctx.session,
			}).lean<RunRow>();
			if (!run) {
				throw runNotFound();
			}
			return (run.active && (await endRun(ctx, run, "stopped", now))) || run;
		}
	);
	return { ended: viewOf(ended), summary: await winRunSummary(player, now) };
}
