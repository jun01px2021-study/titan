// Admin XP hooks for website moderation (#1164): reports, gallery decisions
// and content removals. Called after the action's transaction commits; never
// throws (./ledger.ts `…Safely`, lookups caught here).
//
// - Report (source `report`, "Reports and tickets closed"): a ticket closed
//   with an outcome pays the staff member who closes it, once per ticket. A
//   report (support/submissions/report-kind.ts or the reports group) has one
//   when staff close it one by one (close, reply and close, "show the comment
//   again") or approve it; any other ticket only when staff answered it (reply
//   and close, or a close while a staff reply is the last word). A bulk close
//   is clean-up and pays nothing. A staff reopen or a reversed approval takes
//   it back; a player's reply that reopens the ticket does not. The target is
//   the ticket's owner, so staff tickets pay nothing. Ban appeals pay through
//   `appeal` (./hooks-bans.ts), never here.
// - Gallery: accepting or rejecting a screenshot submission pays the decider
//   once per submission; the target is the player who sent it. Decisions are
//   final, so nothing takes it back.
// - Removal: a staff removal (deleted = 2) of a feed post, feed comment,
//   profile wall comment, forum thread or forum comment, or a staff delete of
//   someone else's event comment, pays the staff member once per item; the
//   target is the author. Restoring it takes the XP back at any age: a
//   restore says the removal was wrong.
import type { mongoose } from "@hype/db";

import { logEvent } from "../../lib/request-log";
import { storeOfNumber } from "../support/cases";
import { categoryGroup } from "../support/categories";
import { isReportTicket } from "../support/submissions/report-kind";
import { grantAdminXpSafely, takeBackAdminXpSafely } from "./ledger";

type Id = string | mongoose.Types.ObjectId;

interface ReportTicket {
	category?: string | null;
	number: number;
	ref?: { type?: string | null } | null;
	steamId?: string | null;
	userId: mongoose.Types.ObjectId;
}

export interface TicketXpOptions {
	/** Staff answered it: a staff reply is the last word (or closes it). */
	answered?: boolean;
	at?: Date;
}

/** Pays for this ticket: a report always, another ticket once answered. */
export function ticketHasOutcome(
	ticket: ReportTicket,
	answered: boolean
): boolean {
	const group = categoryGroup(ticket.category ?? "");
	if (group === "bans") {
		return false;
	}
	return answered || group === "reports" || isReportTicket(ticket);
}

/**
 * A ticket closed (or a report approved) by `staffId` (null: not a staff
 * action, nothing paid). Pays once per ticket, whichever comes first.
 */
export async function adminXpForReport(
	number: number,
	staffId: Id | null,
	opts: TicketXpOptions = {}
): Promise<void> {
	if (!staffId) {
		return;
	}
	let ticket: ReportTicket | null;
	try {
		const { records } = await storeOfNumber(number);
		ticket = await records
			.findOne(
				{ number },
				{ category: 1, number: 1, ref: 1, steamId: 1, userId: 1 }
			)
			.lean<ReportTicket>();
	} catch (error) {
		logEvent(
			"warn",
			{ action: "admin_xp.report_lookup_failed", number },
			error
		);
		return;
	}
	if (!(ticket && ticketHasOutcome(ticket, opts.answered === true))) {
		return;
	}
	await grantAdminXpSafely({
		at: opts.at ?? new Date(),
		reason: `closed ticket #${number} (${ticket.category || "report"})`,
		source: "report",
		sourceId: String(number),
		target: { steamId: ticket.steamId ?? null, userId: ticket.userId },
		userId: staffId,
	});
}

/** Reopened tickets (or a reversed approval): take their XP back. */
export async function adminXpReportsReopened(
	numbers: readonly number[],
	reason: string,
	at = new Date()
): Promise<void> {
	await Promise.all(
		numbers.map((number) =>
			takeBackAdminXpSafely({
				at,
				reason: `${reason} (ticket #${number})`,
				source: "report",
				sourceId: String(number),
			})
		)
	);
}

export interface GalleryXpInput {
	at?: Date;
	decision: "accepted" | "rejected";
	player: { steamId?: string | null; userId: Id };
	staffId: Id;
	submissionId: string;
}

/** A decided screenshot submission pays its decider once. */
export async function adminXpForGallery(input: GalleryXpInput): Promise<void> {
	await grantAdminXpSafely({
		at: input.at ?? new Date(),
		reason: `${input.decision} screenshot submission ${input.submissionId}`,
		source: "gallery",
		sourceId: input.submissionId,
		target: {
			steamId: input.player.steamId ?? null,
			userId: input.player.userId,
		},
		userId: input.staffId,
	});
}

export const REMOVAL_KINDS = {
	comment: "feed comment",
	event_comment: "event comment",
	forum_comment: "forum comment",
	forum_thread: "forum thread",
	post: "feed post",
	wall: "profile comment",
} as const;
export type RemovalKind = keyof typeof REMOVAL_KINDS;

export interface RemovalXpInput {
	at?: Date;
	author: { steamId?: string | null; userId?: Id | null };
	id: Id;
	kind: RemovalKind;
	staffId: Id;
}

export const removalId = (kind: RemovalKind, id: Id) => `${kind}:${String(id)}`;

/** A staff removal of someone's content pays once per item. */
export async function adminXpForRemoval(input: RemovalXpInput): Promise<void> {
	const who = input.author.steamId || String(input.author.userId ?? "");
	await grantAdminXpSafely({
		at: input.at ?? new Date(),
		reason: `removed ${REMOVAL_KINDS[input.kind]} ${String(input.id)} by "${who}"`,
		source: "removal",
		sourceId: removalId(input.kind, input.id),
		target: {
			steamId: input.author.steamId ?? null,
			userId: input.author.userId ?? null,
		},
		userId: input.staffId,
	});
}

/** Removed content restored: take the removal's XP back. */
export async function adminXpRemovalRestored(
	kind: RemovalKind,
	id: Id,
	at = new Date()
): Promise<void> {
	await takeBackAdminXpSafely({
		at,
		reason: `${REMOVAL_KINDS[kind]} restored`,
		source: "removal",
		sourceId: removalId(kind, id),
	});
}
