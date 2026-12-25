// Undo of staff actions from the staff log (`/admin/logs`, #498). Only an
// entry that stored how to take it back (`logStaffAction` with `on.undo`) can
// be undone, once, and only while nothing newer happened to the same target.
// The way back is the same service as the button on the feature's own page, so
// its rules, notices and log line apply here too.
import { outranks, type Role } from "@hype/auth";
import type { ServerLogRow, ServerLogUndo } from "@hype/contracts/admin";
import { type mongoose, ServerLogModel, UserModel } from "@hype/db";
import { isCommitOutcomeUnknown } from "@hype/db/lib/tx";

import { setFlag } from "../core/flags";
import {
	staffRestoreReply,
	staffRestoreThread,
	staffUpdateThread,
} from "../forum/staff-actions";
import { moveServersBack } from "../servers/server-moves";
import { staffRestoreContent } from "../social/staff-actions";
import { AdminError } from "./errors";
import { liftIpBan } from "./ip-bans";
import {
	type LogUndo,
	logStaffAction,
	type StaffActor,
	type searchLogs,
	toServerLogDto,
} from "./logs";
import { liftShadowBan } from "./shadow-bans";
import { ownerOnly, saveStaffAccess } from "./staff-access";
import { liftTradeBan } from "./trade-bans";

type UndoActor = StaffActor & { role: Role };
type LogDoc = Awaited<ReturnType<typeof searchLogs>>[number];

const notUndoable = () =>
	new AdminError(
		409,
		"NOT_UNDOABLE",
		"This action can't be undone from the log."
	);

const alreadyUndone = () =>
	new AdminError(409, "ALREADY_UNDONE", "This action was already undone.");

/**
 * Access is the owner's (#498), also when the owner who changed it has lost
 * the role since, so that their entry no longer ranks above an admin.
 */
const mayReverse = (undo: LogDoc["undo"], role: Role): boolean =>
	(undo as LogUndo | null | undefined)?.kind !== "access" || role === "root";

/** Roles now of the staff members who did the actions, by user id. */
async function rolesOf(
	ids: (mongoose.Types.ObjectId | null | undefined)[]
): Promise<Map<string, string | null | undefined>> {
	const users = await UserModel.find(
		{ _id: { $in: ids.flatMap((id) => id ?? []) } },
		{ role: 1 }
	).lean<{ _id: unknown; role?: string | null }[]>();
	return new Map(users.map((u) => [String(u._id), u.role]));
}

/** When each target was last changed by staff. */
async function lastChanges(targets: string[]): Promise<Map<string, Date>> {
	const rows = await ServerLogModel.aggregate<{ _id: string; at: Date }>([
		{ $match: { target: { $in: targets } } },
		{ $group: { _id: "$target", at: { $max: "$createdAt" } } },
	]);
	return new Map(rows.map((r) => [r._id, r.at]));
}

/** Log rows for the browser, with what `viewer` can still undo on them. */
export async function toLogRowsWithUndo(
	docs: LogDoc[],
	viewer: { role: Role }
): Promise<ServerLogRow[]> {
	const open = docs.filter((d) => d.undo && d.target && !d.undoneAt);
	const [roles, changed] = await Promise.all([
		rolesOf(open.map((d) => d.actorId)),
		lastChanges(open.map((d) => String(d.target))),
	]);
	const undoOf = (d: LogDoc): ServerLogUndo | null => {
		if (d.undoneAt) {
			return {
				at: d.undoneAt.toISOString(),
				by: d.undoneBy || "Staff",
				state: "undone",
			};
		}
		const last = d.undo && d.target ? changed.get(d.target) : undefined;
		return last &&
			mayReverse(d.undo, viewer.role) &&
			last.getTime() <= d.createdAt.getTime() &&
			!outranks(roles.get(String(d.actorId)), viewer.role)
			? { state: "ready" }
			: null;
	};
	return docs.map((d) => {
		const undo = undoOf(d);
		return { ...toServerLogDto(d), ...(undo ? { undo } : {}) };
	});
}

async function reverse(actor: UndoActor, undo: LogUndo, reason: string) {
	switch (undo.kind) {
		case "access":
			await saveStaffAccess(actor, undo.key, undo.role, reason);
			return;
		case "content":
			await staffRestoreContent(actor, undo.content, undo.id, reason);
			return;
		case "flag":
			await setFlag(undo.key, undo.enabled, actor.id);
			await logStaffAction(
				actor,
				`turned the ${undo.key} feature flag ${undo.enabled ? "on" : "off"} reason: ${reason}`,
				{
					on: {
						target: `flag:${undo.key}`,
						undo: { enabled: !undo.enabled, key: undo.key, kind: "flag" },
					},
				}
			);
			return;
		case "ip-ban":
			await liftIpBan(actor, undo.id, reason);
			return;
		case "map-pool-servers":
		case "template-servers":
			await moveServersBack(actor, undo, reason);
			return;
		case "reply":
			await staffRestoreReply(actor, undo.id, reason);
			return;
		case "shadow-ban":
			await liftShadowBan(actor, undo.id, reason);
			return;
		case "thread":
			await staffRestoreThread(actor, undo.id, reason);
			return;
		case "thread-update":
			await staffUpdateThread(actor, undo.id, undo.patch, reason);
			return;
		case "trade-ban":
			await liftTradeBan(actor, undo.id, reason);
			return;
		default:
			throw notUndoable();
	}
}

/**
 * `POST /api/admin/logs/:id/undo` { reason }. The entry is claimed before
 * the way back runs, so of two staff members who press Undo at the same
 * moment one gets the error; a way back that is refused frees it again. The
 * log line of the way back names the entry and the reason.
 */
export async function undoStaffAction(
	actor: UndoActor,
	logId: string,
	reason: string
): Promise<void> {
	const log = await ServerLogModel.findById(logId, {
		actorId: 1,
		createdAt: 1,
		target: 1,
		undo: 1,
		undoneAt: 1,
	}).lean();
	if (!log) {
		throw new AdminError(404, "NOT_FOUND", "Log not found");
	}
	if (!(log.undo && log.target)) {
		throw notUndoable();
	}
	if (!mayReverse(log.undo, actor.role)) {
		throw ownerOnly();
	}
	if (log.undoneAt) {
		throw alreadyUndone();
	}
	const roles = await rolesOf([log.actorId]);
	if (outranks(roles.get(String(log.actorId)), actor.role)) {
		throw new AdminError(
			403,
			"FORBIDDEN",
			"This was done by staff with a higher role."
		);
	}
	const newer = await ServerLogModel.exists({
		_id: { $ne: log._id },
		createdAt: { $gte: log.createdAt },
		target: log.target,
	});
	if (newer) {
		throw new AdminError(
			409,
			"CHANGED_SINCE",
			"Staff changed this again later. Use its own page instead."
		);
	}
	const claim = await ServerLogModel.updateOne(
		{ _id: log._id, undoneAt: null },
		{
			$set: {
				undoneAt: new Date(),
				undoneBy: actor.name,
				undoneById: actor.id,
			},
		}
	);
	if (claim.modifiedCount !== 1) {
		throw alreadyUndone();
	}
	try {
		await reverse(
			actor,
			log.undo as LogUndo,
			`undo of log entry ${logId}: ${reason}`
		);
	} catch (error) {
		// Nobody knows whether it was saved: a second try could do it twice.
		if (!isCommitOutcomeUnknown(error)) {
			await ServerLogModel.updateOne(
				{ _id: log._id },
				{ $unset: { undoneAt: 1, undoneBy: 1, undoneById: 1 } }
			);
		}
		throw error;
	}
}
