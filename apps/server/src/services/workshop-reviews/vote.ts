// Workshop reviews (#1824): no one staff member decides alone what players
// get from the Workshop, and nobody decides on their own work.
//
// A vote opens with every submission and mission sent in, every balance change
// by staff, and every balance suggestion that passed the player vote
// (./store.ts). The rules are the ones for bans (../admin/staff-vote.ts), with
// their own two numbers (./settings.ts). The vote that brings "accept" to the
// number needed puts it live in the same transaction, so it happens once, or
// that vote is not recorded and the voter reads why. A vote still open after 7
// days goes to root, who decides it with a reason, never on their own work.
// What each kind changes: ./kinds.ts.
import {
	WORKSHOP_REVIEW_CHOICES,
	type WorkshopReviewDecideInput,
	type WorkshopReviewOutcome,
	type WorkshopReviewVoteInput,
} from "@hype/contracts/workshop-reviews";
import { type mongoose, WorkshopReviewModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { activeStaff, notifyEach } from "../admin/ban-review-notify";
import { AdminError } from "../admin/errors";
import { logStaffAction } from "../admin/logs";
import {
	closeVoteRow,
	pushVote,
	sideReached,
	voteClosed,
	voteMissing,
} from "../admin/staff-vote";
import type { ItemActor } from "../inventory/staff-items/audit";
import { REVIEW_KINDS } from "./kinds";
import {
	type ReviewRow,
	reviewName,
	votesText,
	WORKSHOP_VOTE,
	workshopReviewHref,
} from "./store";

type Session = mongoose.ClientSession;
type Id = string | mongoose.Types.ObjectId;
type Decided = Exclude<WorkshopReviewOutcome, "void">;

const OUTCOME_OF = { accept: "accepted", decline: "declined" } as const;

/** What the creator reads of a decline. */
const REASON_MAX = 900;

/** Root may decide it: it is overdue, or nobody can vote on it. */
export const isForRoot = (
	row: Pick<ReviewRow, "dueAt" | "required" | "status">,
	now: Date
): boolean =>
	row.status === "open" &&
	(row.required === 0 || row.dueAt.getTime() <= now.getTime());

/** The open vote at the version the actor read, which they did not make. */
async function readOpen(
	id: Id,
	actor: ItemActor,
	revision: number,
	session: Session | null
): Promise<ReviewRow> {
	const row = await WorkshopReviewModel.findById(id)
		.session(session)
		.lean<ReviewRow>();
	if (!row) {
		throw voteMissing();
	}
	if (row.status !== "open") {
		throw voteClosed();
	}
	if (String(row.creatorId) === String(actor.id)) {
		throw new AdminError(
			403,
			"OWN_SUBMISSION",
			"You made this one, so other staff decide on it."
		);
	}
	if (row.revision !== revision) {
		throw new AdminError(
			409,
			"REVIEW_CHANGED",
			"It changed since you opened this page. Look at it again, then decide."
		);
	}
	return row;
}

async function assertNotBlocked(row: ReviewRow): Promise<void> {
	const { blocked } = await REVIEW_KINDS[row.kind].describe(row);
	if (blocked) {
		throw new AdminError(409, "REVIEW_BLOCKED", blocked);
	}
}

/** What its creator reads: the reasons of everyone who voted against it. */
const declineReason = (votes: ReviewRow["votes"]): string =>
	[
		...new Set(
			votes.filter((v) => v.choice === "decline").map((v) => v.reason.trim())
		),
	]
		.join(" ")
		.slice(0, REASON_MAX);

interface ReviewEnd {
	by: ItemActor;
	/** Root's reason; null when the vote decided it. */
	note: string | null;
	outcome: Decided;
}

/** Close the vote and do what it decided. Inside the caller's transaction. */
async function settle(
	row: ReviewRow,
	{ by, note, outcome }: ReviewEnd,
	now: Date,
	session: Session
): Promise<void> {
	const override = note !== null;
	const kind = REVIEW_KINDS[row.kind];
	await closeVoteRow(
		WORKSHOP_VOTE,
		row._id,
		{ by, note, outcome, override },
		now,
		session
	);
	const reason = note ?? declineReason(row.votes);
	if (outcome === "accepted") {
		await kind.accept(row, by, session);
	} else {
		await kind.decline(row, by, reason, session);
	}
	const how = override
		? `Root decided it without the vote: ${note}`
		: `Staff voted ${votesText(row.votes)}.`;
	await logStaffAction(
		by,
		`${override ? "decided by root" : "settled by staff vote"}: ${reviewName(row)} ${outcome} (${note ?? votesText(row.votes)}) [vote ${String(row._id)}]`,
		{ session }
	);
	const told: (Id | null | undefined)[] = override
		? (await activeStaff(session)).map((s) => s.id)
		: row.votes.map((v) => v.voterId);
	if (row.kind === "balance") {
		// Made by staff; every other creator gets a message of its own kind.
		told.push(row.creatorId);
	}
	await notifyEach(
		told,
		{
			href: workshopReviewHref(row._id),
			message: `${reviewName(row)} is ${outcome}. ${how}${row.kind === "balance" && outcome === "declined" && !override ? ` ${reason}` : ""}`,
			title: outcome === "accepted" ? "Accepted by staff" : "Declined by staff",
			type: "workshop-review.decided",
		},
		session,
		by.id
	);
}

const afterCommit = (row: ReviewRow, outcome: Decided | null) => {
	if (outcome === "accepted") {
		REVIEW_KINDS[row.kind].afterAccept?.();
	}
};

/**
 * POST /api/admin/workshop-reviews/:id/vote. One vote per voter, final unless
 * what goes live changes. The vote that brings a side to the number needed
 * decides it; when it can't go live, that vote is refused with the reason.
 */
export async function castWorkshopReviewVote(
	actor: ItemActor,
	id: Id,
	input: WorkshopReviewVoteInput,
	now = new Date()
): Promise<{ outcome: Decided | null }> {
	const { choice, revision } = input;
	const reason = input.reason.trim();
	if (choice === "accept") {
		await assertNotBlocked(await readOpen(id, actor, revision, null));
	}
	const { outcome, row } = await withTransaction(async (session) => {
		await readOpen(id, actor, revision, session);
		const doc = await pushVote<ReviewRow>(
			WORKSHOP_VOTE,
			id,
			actor,
			{ choice, reason },
			now,
			session
		);
		await logStaffAction(
			actor,
			`voted to ${choice} ${reviewName(doc)} (${reason})`,
			{ session }
		);
		const side = sideReached(doc, WORKSHOP_REVIEW_CHOICES);
		if (!side) {
			return { outcome: null, row: doc };
		}
		await settle(
			doc,
			{ by: actor, note: null, outcome: OUTCOME_OF[side] },
			now,
			session
		);
		return { outcome: OUTCOME_OF[side], row: doc };
	});
	afterCommit(row, outcome);
	return { outcome };
}

/** POST /api/admin/workshop-reviews/:id/decide (root): an overdue vote. */
export async function decideWorkshopReview(
	actor: ItemActor,
	id: Id,
	input: WorkshopReviewDecideInput,
	now = new Date()
): Promise<{ outcome: Decided }> {
	const { outcome, revision } = input;
	const before = await readOpen(id, actor, revision, null);
	if (!isForRoot(before, now)) {
		throw new AdminError(
			409,
			"REVIEW_NOT_DUE",
			"Staff still have time to vote on this. Root decides once the vote is overdue."
		);
	}
	if (outcome === "accepted") {
		await assertNotBlocked(before);
	}
	const row = await withTransaction(async (session) => {
		const doc = await readOpen(id, actor, revision, session);
		await settle(
			doc,
			{ by: actor, note: input.reason.trim(), outcome },
			now,
			session
		);
		return doc;
	});
	afterCommit(row, outcome);
	return { outcome };
}
