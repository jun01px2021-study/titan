// One-off for titantf/titan#2046: runs of Smissmas Sleigh Run that were flown
// while a play counted at most 120 points for its campaign step. The steps are
// raised to what the player's saved runs are worth, by the rules a new run
// counts by (@hype/contracts/arcade-tasks, daily caps included), and through
// the counter a new run goes through, so a step that is reached now pays as
// always. A step is set against the total of all runs, never added to, so it
// is safe to repeat; it only ever goes up. Run by jobs/pkg-challenges.ts.
import {
	ARCADE_TASK_RULES,
	type ArcadeTaskCode,
	arcadeTaskAllowance,
	arcadeTaskEvents,
} from "@hype/contracts/arcade-tasks";
import { sleighSeason } from "@hype/contracts/sleigh-season";
import {
	ChallengeModel,
	ChallengeSetModel,
	LawModuleModel,
	mongoose,
	SleighRunModel,
	UserChallengeModel,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import { utcDay } from "../game/core/counters";
import { getCounterPrefixHandler } from "../game/core/registry";
import { siteCtxIn } from "../game/core/site-ctx";

type Id = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

export const REPAIR_ID = "sleigh-campaign-2046";

interface SavedRun {
	_id: Id;
	delivered?: number | null;
	finished?: boolean | null;
	finishedAt?: Date | null;
	score?: number | null;
}

interface Step {
	code: ArcadeTaskCode;
	goal: number;
}

export interface RepairReport {
	/** Players with a step below what their runs are worth. */
	players: number;
	/** Steps that went up (none on a dry run). */
	raised: number;
	/** The saved runs of those players. */
	runs: number;
	/** Steps that should have gone up and did not. */
	skipped: number;
}

/** What a player's saved runs are worth for each step. */
export function worthOf(
	runs: readonly SavedRun[]
): Map<ArcadeTaskCode, number> {
	const worth = new Map<ArcadeTaskCode, number>();
	const days = new Map<string, number>();
	for (const { delivered, finished, finishedAt, score } of runs) {
		// A run without a delivery is no play: it counts for nothing (./runs.ts).
		if (!(delivered && finishedAt)) {
			continue;
		}
		const events = arcadeTaskEvents({
			action: "delivery",
			finished: finished ?? false,
			game: "sleigh",
			score: score ?? 0,
			units: delivered,
		});
		for (const { amount, code } of events) {
			const had = worth.get(code) ?? 0;
			if (ARCADE_TASK_RULES[code].reach) {
				worth.set(code, Math.max(had, amount));
				continue;
			}
			const day = `${code} ${utcDay(finishedAt)}`;
			const today = days.get(day) ?? 0;
			const allowed = arcadeTaskAllowance(code, amount, today);
			days.set(day, today + allowed);
			worth.set(code, had + allowed);
		}
	}
	return worth;
}

/** The three steps of this December's campaign, by challenge id. */
async function stepsOf(setId: Id): Promise<Map<string, Step>> {
	const challenges = await ChallengeModel.find(
		{ setId },
		{ lawModuleId: 1, points: 1 }
	).lean();
	const modules = await LawModuleModel.find(
		{ _id: { $in: challenges.map((c) => c.lawModuleId) } },
		{ code: 1 }
	).lean();
	const codes = new Map(modules.map((m) => [String(m._id), m.code]));
	return new Map(
		challenges.map((c) => [
			String(c._id),
			{
				code: codes.get(String(c.lawModuleId)) as ArcadeTaskCode,
				goal: c.points,
			},
		])
	);
}

/** A player's open steps that are below what the saved runs are worth. */
async function shortOf(
	userId: Id,
	{ setId, steps, year }: { setId: Id; steps: Map<string, Step>; year: number },
	session?: Session
) {
	const options = session ? { session } : {};
	const rows = await UserChallengeModel.find(
		{ setId, status: "active", userId },
		{ challengeId: 1, progress: 1 },
		options
	).lean();
	const runs = await SleighRunModel.find(
		{ status: "done", userId, year },
		{ delivered: 1, finished: 1, finishedAt: 1, score: 1 },
		options
	)
		.sort({ startedAt: 1 })
		.lean<SavedRun[]>();
	const worth = worthOf(runs);
	const entries = rows.flatMap(({ _id, challengeId, progress }) => {
		const step = steps.get(String(challengeId));
		const due = step ? Math.min(step.goal, worth.get(step.code) ?? 0) : 0;
		const delta = due - (progress ?? 0);
		const id = String(_id);
		return delta > 0 ? [{ delta, key: `challenge:${id}`, parts: [id] }] : [];
	});
	return { entries, runs };
}

/** Raises one player's steps; how many went up. */
async function raise(
	userId: Id,
	campaign: Parameters<typeof shortOf>[1],
	now: Date
): Promise<number> {
	const count = getCounterPrefixHandler("challenge");
	if (!count) {
		throw new Error("The game domains are not loaded");
	}
	return await withTransaction(async (session) => {
		// Read again: a run may have ended since.
		const { entries, runs } = await shortOf(userId, campaign, session);
		const last = runs.at(-1);
		if (!last || entries.length === 0) {
			return 0;
		}
		const ctx = await siteCtxIn(
			{
				ledgerRef: { id: last._id, type: "SleighRun" },
				now,
				type: "site.arcade.sleigh.repair",
				userId,
			},
			session
		);
		if (!ctx) {
			return 0;
		}
		const done = await count(ctx, entries, {
			from: now,
			to: now,
			verified: true,
		});
		return entries.length - (done?.ignored?.length ?? 0);
	});
}

/** Counts what is missing, or with `apply` puts it right. Null when there is no
 * campaign to put right. */
export async function repairSleighCampaign({
	apply,
	now = new Date(),
	signal,
}: {
	apply: boolean;
	now?: Date;
	signal?: AbortSignal;
}): Promise<RepairReport | null> {
	const { open, year } = sleighSeason(now);
	const set = open
		? await ChallengeSetModel.findOne(
				{ seasonKey: `sleigh-run-${year}` },
				{ _id: 1 }
			).lean()
		: null;
	if (!set) {
		return null;
	}
	const campaign = { setId: set._id, steps: await stepsOf(set._id), year };
	const users = await UserChallengeModel.distinct("userId", {
		setId: set._id,
		status: "active",
	});
	const report: RepairReport = { players: 0, raised: 0, runs: 0, skipped: 0 };
	for (const userId of users) {
		signal?.throwIfAborted();
		// biome-ignore lint/performance/noAwaitInLoops: a one-off, one player at a time
		const { entries, runs } = await shortOf(userId, campaign);
		if (entries.length === 0) {
			continue;
		}
		report.players += 1;
		report.runs += runs.length;
		if (apply) {
			const raised = await raise(userId, campaign, now);
			report.raised += raised;
			report.skipped += Math.max(0, entries.length - raised);
		}
	}
	return report;
}

const markers = () =>
	mongoose.connection.collection<{ _id: string; at: Date }>("data_migrations");

/**
 * Puts the campaign right until `last` finds nothing to raise: that writes a
 * marker, and every call after it is a single read (null). It is not `last`
 * during a deploy: a server on its way out may still count a run the old way.
 */
export async function repairSleighCampaignOnce({
	last,
	now = new Date(),
	signal,
}: {
	last: boolean;
	now?: Date;
	signal?: AbortSignal;
}): Promise<RepairReport | null> {
	if (await markers().findOne({ _id: REPAIR_ID })) {
		return null;
	}
	const report = await repairSleighCampaign({ apply: true, now, signal });
	if (last && report?.raised === 0) {
		await markers()
			.insertOne({ _id: REPAIR_ID, at: now })
			.catch((error: unknown) => {
				if (!isDuplicateKeyError(error)) {
					throw error;
				}
			});
	}
	return report;
}
