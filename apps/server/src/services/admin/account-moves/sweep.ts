// What is left after the switch of a move (#246): the player's rows in every
// other collection still name the old SteamID64. The `core-account-moves` job
// (jobs/pkg-core.ts) gives them the new one, one field at a time.
//
// It can stop anywhere and go on later: a field it has finished is noted on
// the record of the move, and a field done twice finds nothing the second
// time. Items and balances are keyed by user id and are not touched here.
//
// Before the fields it repeats what the transaction of the move could not be
// sure of: requests that ran at the same moment may have signed somebody in or
// opened a trade. Those steps are noted like a field.
//
// A row that cannot take the new SteamID64 (the new account already has the
// same row) keeps the old one, is counted on the record and reported to staff.
import { AccountMoveModel, mongoose, UserModel } from "@hype/db";
import { mirrorSteamBan } from "@hype/db/lib/bans";
import { isDuplicateKeyError } from "@hype/db/lib/errors";

import { triggerJobs } from "../../../jobs/queue/store";
import { errorMessage } from "../../../lib/errors";
import { resyncBans } from "../ban-lift";
import { AdminError } from "../errors";
import { logStaffAction, type StaffActor } from "../logs";
import { openBlockers } from "./blockers";
import { pathKey, type SteamPath, steamPaths, steamUpdate } from "./paths";
import type { MoveRow } from "./record";
import { targetRows } from "./rows";
import {
	afterLinksRemoved,
	endSignIns,
	otherSignInsSince,
	type RemovedLink,
} from "./sign-ins";

/** Name of the job that runs the sweep. */
export const ACCOUNT_MOVES_JOB = "core-account-moves";
/** The queue key the event triggers use: one waiting run per job. */
const TRIGGER_KEY = "event";
/** A run that died gives the move back after this; the job stops sooner. */
const LEASE_MS = 35 * 60_000;
const RETRY_MS = 10 * 60_000;
export const MAX_ATTEMPTS = 10;
/** Moves per job run. */
const BATCH = 5;
/** What staff read on the player's page; the error itself is in the log. */
const STOPPED_TEXT =
	"The last run stopped on an error. The server log has the details.";

export interface SweepContext {
	alert: (
		kind: string,
		message: string,
		data?: Record<string, unknown>
	) => Promise<void>;
	log: (message: string, data?: Record<string, unknown>) => void;
	now: Date;
	paths?: readonly SteamPath[];
	signal?: AbortSignal;
}

/** Ask for a run now; the schedule of the job is the way back when this fails. */
export const wakeSweep = (): Promise<unknown> =>
	triggerJobs([
		{ key: TRIGGER_KEY, name: ACCOUNT_MOVES_JOB, runAt: new Date() },
	]);

interface PathResult {
	clashes: number;
	rewritten: number;
}

/** The rows of the locked account itself keep what they are. */
const rowsOf = (
	at: SteamPath,
	move: MoveRow,
	filter: Record<string, unknown>
) =>
	at.ownerPath
		? { ...filter, [at.ownerPath]: { $ne: move.shellUserId } }
		: filter;

/** One row after another, so one that clashes does not stop the rest. */
async function rewriteOneByOne(
	at: SteamPath,
	move: MoveRow
): Promise<PathResult> {
	const { arrayFilters, filter, update } = steamUpdate(
		at,
		move.fromSteamId,
		move.toSteamId
	);
	const { collection } = at.model;
	const options = arrayFilters.length > 0 ? { arrayFilters } : {};
	const result: PathResult = { clashes: 0, rewritten: 0 };
	const ids = await collection
		.find(rowsOf(at, move, filter), { projection: { _id: 1 } })
		.toArray();
	for (const { _id } of ids) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: each row may clash on its own
			const { modifiedCount } = await collection.updateOne(
				{ ...filter, _id },
				update,
				options
			);
			result.rewritten += modifiedCount;
		} catch (error) {
			if (!isDuplicateKeyError(error)) {
				throw error;
			}
			result.clashes += 1;
		}
	}
	return result;
}

async function rewritePath(at: SteamPath, move: MoveRow): Promise<PathResult> {
	const { arrayFilters, filter, update } = steamUpdate(
		at,
		move.fromSteamId,
		move.toSteamId
	);
	try {
		const { modifiedCount } = await at.model.collection.updateMany(
			rowsOf(at, move, filter),
			update,
			arrayFilters.length > 0 ? { arrayFilters } : {}
		);
		return { clashes: 0, rewritten: modifiedCount };
	} catch (error) {
		if (!isDuplicateKeyError(error)) {
			throw error;
		}
		return await rewriteOneByOne(at, move);
	}
}

/** Note a finished field and its counts in one write. */
async function finishPath(
	at: SteamPath,
	move: MoveRow,
	{ clashes, rewritten }: PathResult
): Promise<void> {
	const inc: Record<string, number> = {};
	if (rewritten > 0) {
		inc[`rewritten.${at.collection}`] = rewritten;
	}
	if (clashes > 0) {
		inc[`clashes.${at.collection}`] = clashes;
	}
	await AccountMoveModel.updateOne(
		{ _id: move._id },
		{
			$addToSet: { finishedPaths: pathKey(at) },
			...(Object.keys(inc).length > 0 ? { $inc: inc } : {}),
		}
	);
}

/**
 * Rows of value on the locked account: something reached the old SteamID64
 * while the accounts were switched. Never moved by itself; staff are told.
 */
async function leftovers(move: MoveRow): Promise<string | null> {
	const { clashes } = await targetRows(
		{ steamId: move.fromSteamId, userId: move.shellUserId },
		{ movedTo: move.toSteamId }
	);
	return clashes.length > 0
		? `The locked account still has rows in: ${clashes
				.map((row) => `${row.collection} (${row.count})`)
				.join(", ")}`
		: null;
}

/**
 * Something was opened on either account while they were switched: a trade, an
 * order, a donation the bot was accepting. The other side may still look for
 * the old SteamID64, so staff look at it; nothing is undone by itself.
 */
async function reportOpenThings(
	move: MoveRow,
	ctx: SweepContext
): Promise<void> {
	const sides = [
		{ side: "from", steamId: move.toSteamId, userId: move.userId },
		{ side: "to", steamId: move.fromSteamId, userId: move.shellUserId },
	] as const;
	const rows = await Promise.all(
		sides.map(async ({ side, ...subject }) => {
			const user = await UserModel.findById(subject.userId, { role: 1 }).lean<{
				role?: string | null;
			}>();
			return await openBlockers({ ...subject, role: user?.role }, side);
		})
	);
	// The player may be back in game already, with the new Steam account.
	const open = rows
		.flat()
		.filter((row) => !(row.side === "from" && row.code === "in-game"));
	if (open.length > 0) {
		await ctx.alert(
			"account-move-open",
			"Something was opened while a player was moved to another Steam account. Check it on the player's page and on the locked account.",
			{
				move: String(move._id),
				open: open.map(({ code, side }) => `${side}:${code}`),
			}
		);
	}
}

/** Discord roles and GitHub medals of the links the move removed. */
async function cleanUpLinks(move: MoveRow, ctx: SweepContext): Promise<void> {
	const links = move.removedLinks as RemovedLink[] | null | undefined;
	if (!links?.length) {
		return;
	}
	try {
		await afterLinksRemoved(move.userId, move.toSteamId, links);
	} catch (error) {
		// Only a role that stays a while longer: the move goes on.
		ctx.log("account move: roles of removed links not cleaned up", {
			error: errorMessage(error),
			move: String(move._id),
		});
	}
	await AccountMoveModel.updateOne(
		{ _id: move._id },
		{ $set: { removedLinks: null } }
	);
}

/**
 * After a stolen account: a way in that was being added while the move removed
 * them all may have landed behind it. It can also be the player's own by now,
 * so staff look at it and nothing is removed by itself.
 */
async function reportNewSignIns(
	move: MoveRow,
	ctx: SweepContext
): Promise<void> {
	if (
		move.removedSignIns &&
		(await otherSignInsSince(move.userId, move.createdAt))
	) {
		await ctx.alert(
			"account-move-sign-ins",
			"A stolen account was moved, and another way to sign in or an app was added right after. Ask the player whether it is theirs.",
			{ move: String(move._id) }
		);
	}
}

/** The steps before the fields, by the name that is noted when one is done. */
const FIRST_STEPS: readonly [
	name: string,
	run: (move: MoveRow, ctx: SweepContext) => Promise<void>,
][] = [
	["step:sign-ins", (move) => endSignIns(move)],
	["step:links", cleanUpLinks],
	["step:new-sign-ins", reportNewSignIns],
	["step:open-things", reportOpenThings],
];

/**
 * A ban written for the old SteamID64 during the move has the new one by now:
 * put it on the player's account and have the game servers read both again.
 */
async function refreshBans(move: MoveRow, now: Date): Promise<void> {
	await mirrorSteamBan(move.userId, move.toSteamId, now);
	await resyncBans(move.toSteamId, now);
	await resyncBans(move.fromSteamId, now);
}

/** Run the sweep of one claimed move. False when it was told to stop. */
async function sweepMove(move: MoveRow, ctx: SweepContext): Promise<boolean> {
	const finished = new Set(move.finishedPaths);
	for (const [name, runStep] of FIRST_STEPS) {
		if (finished.has(name)) {
			continue;
		}
		// biome-ignore lint/performance/noAwaitInLoops: the sign-ins end first
		await runStep(move, ctx);
		await AccountMoveModel.updateOne(
			{ _id: move._id },
			{ $addToSet: { finishedPaths: name } }
		);
	}
	for (const at of ctx.paths ?? steamPaths()) {
		if (finished.has(pathKey(at))) {
			continue;
		}
		if (ctx.signal?.aborted) {
			return false;
		}
		// biome-ignore lint/performance/noAwaitInLoops: one field at a time keeps the load low
		await finishPath(at, move, await rewritePath(at, move));
	}
	await refreshBans(move, ctx.now);
	const left = await leftovers(move);
	const row = await AccountMoveModel.findOneAndUpdate(
		{ _id: move._id },
		{
			$set: {
				finishedAt: new Date(),
				lastError: left,
				leaseUntil: null,
				status: "done",
			},
		},
		{ returnDocument: "after" }
	).lean<MoveRow>();
	const clashes = Object.keys(row?.clashes ?? {});
	if (left || clashes.length > 0) {
		await ctx.alert(
			"account-move-rest",
			"An account move is done, but some rows stayed on the old account. See the player's page.",
			{ clashes, left, move: String(move._id) }
		);
	}
	return true;
}

/** A run that failed: try again later, or give up and tell staff. */
async function sweepFailed(
	move: MoveRow,
	error: unknown,
	ctx: SweepContext
): Promise<void> {
	const over = move.attempts >= MAX_ATTEMPTS;
	await AccountMoveModel.updateOne(
		{ _id: move._id },
		{
			$set: {
				lastError: STOPPED_TEXT,
				leaseUntil: over ? null : new Date(ctx.now.getTime() + RETRY_MS),
				status: over ? "failed" : "switched",
			},
		}
	);
	ctx.log("account move sweep failed", {
		attempts: move.attempts,
		error: errorMessage(error),
		move: String(move._id),
	});
	if (over) {
		await ctx.alert(
			"account-move-failed",
			"An account move could not finish. The player is on the new Steam account, but some history still names the old one. Press Try again on the player's page.",
			{ move: String(move._id) }
		);
	}
}

/** The job: take the moves with work left, one at a time, and finish them. */
export async function resumeAccountMoves(ctx: SweepContext) {
	const counts = { done: 0, failed: 0, stopped: 0 };
	for (let i = 0; i < BATCH && !ctx.signal?.aborted; i += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: one move at a time
		const move = await AccountMoveModel.findOneAndUpdate(
			{
				$or: [{ leaseUntil: null }, { leaseUntil: { $lte: ctx.now } }],
				status: "switched",
			},
			{
				$inc: { attempts: 1 },
				$set: { leaseUntil: new Date(ctx.now.getTime() + LEASE_MS) },
			},
			{ returnDocument: "after", sort: { createdAt: 1 } }
		).lean<MoveRow>();
		if (!move) {
			break;
		}
		try {
			if (await sweepMove(move, ctx)) {
				counts.done += 1;
			} else {
				counts.stopped += 1;
				await AccountMoveModel.updateOne(
					{ _id: move._id },
					{ $inc: { attempts: -1 }, $set: { leaseUntil: null } }
				);
			}
		} catch (error) {
			counts.failed += 1;
			await sweepFailed(move, error, ctx);
		}
	}
	return counts;
}

/** "Try again" on the player's page: put a move that gave up back to work. */
export async function restartMove(
	actor: StaffActor,
	userId: string
): Promise<MoveRow> {
	const move = await AccountMoveModel.findOneAndUpdate(
		{
			$or: [
				{ userId: new mongoose.Types.ObjectId(userId) },
				{ shellUserId: new mongoose.Types.ObjectId(userId) },
			],
			status: { $in: ["failed", "switched"] },
		},
		// A run that is still going keeps its lease: two never work at once.
		[
			{
				$set: {
					attempts: 0,
					leaseUntil: {
						$cond: [{ $eq: ["$status", "failed"] }, null, "$leaseUntil"],
					},
					status: "switched",
				},
			},
		],
		{ returnDocument: "after", sort: { createdAt: -1 }, updatePipeline: true }
	).lean<MoveRow>();
	if (!move) {
		throw new AdminError(
			409,
			"NOTHING_TO_RESUME",
			"This account has no move that is waiting to finish"
		);
	}
	await logStaffAction(
		actor,
		`restarted the move of "${move.fromSteamId}" to "${move.toSteamId}"`,
		{ on: { target: `user:${String(move.userId)}` } }
	);
	return move;
}
