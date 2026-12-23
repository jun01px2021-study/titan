// Staff review of a report (player and cheater reports, bug reports, content
// reports): "Approve report" credits the reporter reward tickets
// once per ticket (services/reward-tickets/grants.ts, keyed on the ticket
// number); "Reverse approval" takes them back. Closing or replying to the
// ticket grants nothing. The approval also pays the approving staff member
// admin XP once per ticket, and its reversal takes that back (#1164).
import type {
	ReportReview,
	ReportReviewResult,
} from "@hype/contracts/reward-tickets";
import { COMMENT_REPORT_TYPES } from "@hype/contracts/support";
import { type mongoose, PlayerReportModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import { logStaffAction } from "../../admin/logs";
import {
	adminXpForReport,
	adminXpReportsReopened,
} from "../../admin-xp/hooks-site";
import {
	findGrant,
	grantForApproval,
	reverseApproval,
} from "../../reward-tickets/grants";
import { getTicketSettings } from "../../reward-tickets/settings";
import { storeOfNumber } from "../cases";
import { supportConflict, supportForbidden, supportNotFound } from "../errors";
import { type Actor, closeTicket } from "../tickets";
import { isReportTicket as isReport } from "./report-kind";

export { REPORT_REF_TYPES } from "./report-kind";

const isCommentReportType = (
	type: string
): type is (typeof COMMENT_REPORT_TYPES)[number] =>
	(COMMENT_REPORT_TYPES as readonly string[]).includes(type);

type ClientSession = mongoose.ClientSession;

interface TicketRow {
	category?: string;
	number: number;
	ref?: { id?: string | null; type?: string | null } | null;
	userId: mongoose.Types.ObjectId;
}

async function ticketOf(
	number: number,
	session?: ClientSession
): Promise<TicketRow> {
	const { records } = await storeOfNumber(number, session);
	const ticket = await records
		.findOne({ number }, { category: 1, number: 1, ref: 1, userId: 1 })
		.session(session ?? null)
		.lean<TicketRow>();
	if (!ticket) {
		throw supportNotFound("This ticket does not exist.");
	}
	return ticket;
}

async function reviewOf(
	ticket: TicketRow,
	actor: Actor,
	session?: ClientSession
): Promise<ReportReview> {
	const [grant, settings] = await Promise.all([
		findGrant("report", String(ticket.number), session),
		getTicketSettings(session),
	]);
	const approved = Boolean(grant?.active);
	return {
		amount: approved ? (grant?.amount ?? 0) : 0,
		approved,
		approvedAt: approved ? (grant?.approvedAt?.toISOString() ?? null) : null,
		eligible: isReport(ticket),
		perReport: settings.perReport,
		reporterId: String(ticket.userId),
		reversedAt: grant?.reversedAt?.toISOString() ?? null,
		self: String(ticket.userId) === actor.userId,
	};
}

/** GET /api/support/admin/tickets/:number/report-review */
export async function getReportReview(
	number: number,
	actor: Actor
): Promise<ReportReview> {
	return await reviewOf(await ticketOf(number), actor);
}

/** POST /api/support/admin/tickets/:number/report/approve */
export async function approveReport(
	number: number,
	actor: Actor
): Promise<ReportReviewResult> {
	const result = await withTransaction(async (session) => {
		const ticket = await ticketOf(number, session);
		if (!isReport(ticket)) {
			throw supportConflict("NOT_A_REPORT", "This ticket is not a report.");
		}
		if (String(ticket.userId) === actor.userId) {
			throw supportForbidden("You cannot approve your own report.");
		}
		const { perReport } = await getTicketSettings(session);
		const tickets = await grantForApproval(
			{
				actorId: actor.userId,
				amount: perReport,
				source: "report",
				sourceId: String(number),
				userId: ticket.userId,
			},
			session
		);
		if (tickets === null) {
			throw supportConflict(
				"ALREADY_APPROVED",
				"This report is already approved."
			);
		}
		await logStaffAction(
			{ id: actor.userId, name: actor.name, steamId: actor.steamId },
			`approved report ticket #${number} (+${tickets} reward tickets to user ${String(ticket.userId)})`,
			{ session }
		);
		return { ...(await reviewOf(ticket, actor, session)), tickets };
	});
	await adminXpForReport(number, actor.userId);
	return result;
}

/** POST /api/support/admin/tickets/:number/report/reverse { reason } */
export async function reverseReport(
	number: number,
	actor: Actor,
	reason: string
): Promise<ReportReviewResult> {
	const result = await withTransaction(async (session) => {
		const ticket = await ticketOf(number, session);
		const note = reason.trim();
		const tickets = await reverseApproval(
			{
				actorId: actor.userId,
				note,
				source: "report",
				sourceId: String(number),
			},
			session
		);
		if (tickets === null) {
			throw supportConflict(
				"NOT_APPROVED",
				"This report has no approval to reverse."
			);
		}
		await logStaffAction(
			{ id: actor.userId, name: actor.name, steamId: actor.steamId },
			`reversed the approval of report ticket #${number} (-${tickets} reward tickets from user ${String(ticket.userId)}): ${note}`,
			{ session }
		);
		return { ...(await reviewOf(ticket, actor, session)), tickets };
	});
	await adminXpReportsReopened([number], "report approval reversed");
	return result;
}

/**
 * POST /api/support/admin/tickets/:number/report/restore: close a comment
 * report and show the comment again for everyone, the reporters included
 * (#201). Every report of that comment so far stops folding it.
 */
export async function restoreReportedComment(number: number, actor: Actor) {
	const ticket = await ticketOf(number);
	const type = ticket.ref?.type;
	const id = ticket.ref?.id;
	if (!(id && type && isCommentReportType(type))) {
		throw supportConflict(
			"NOT_A_COMMENT_REPORT",
			"This ticket is not a comment report."
		);
	}
	const res = await PlayerReportModel.updateMany(
		{ "ref.id": id, "ref.type": type, restoredAt: { $exists: false } },
		{ $set: { restoredAt: new Date() } }
	);
	if (res.modifiedCount > 0) {
		await logStaffAction(
			{ id: actor.userId, name: actor.name, steamId: actor.steamId },
			`showed reported ${type.replace("_", " ")} ${id} again (report ticket #${number})`
		);
	}
	const closed = await closeTicket(number, actor, { asStaff: true });
	return { ...closed, restored: res.modifiedCount };
}
