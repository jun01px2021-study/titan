// The staff vote on a Workshop submission, a mission or a balance change:
// opening it, changing what goes live, and ending it without a decision. The
// vote itself is the one bans use (../admin/staff-vote.ts); casting a vote and
// what happens when it passes are in ./vote.ts.
//
// Whoever made the thing is never one of its voters, whatever their role.
// Everything here runs in the transaction of what caused it.
import {
	WORKSHOP_REVIEW_KIND_TEXT,
	type WorkshopReviewKind,
} from "@hype/contracts/workshop-reviews";
import { mongoose, WorkshopReviewModel } from "@hype/db";

import { notifyEach } from "../admin/ban-review-notify";
import type { StaffActor } from "../admin/logs";
import {
	closeVoteRow,
	type OpenVote,
	openVoteFields,
	tellVoteOpened,
	type VoteKind,
	type VoteModel,
	votersWithout,
} from "../admin/staff-vote";
import { getWorkshopReviewSettings } from "./settings";

type Session = mongoose.ClientSession;
type ObjectId = mongoose.Types.ObjectId;
type Id = string | ObjectId;

export const WORKSHOP_REVIEWS_HREF = "/admin/workshop-reviews";

export const workshopReviewHref = (id: Id) =>
	`${WORKSHOP_REVIEWS_HREF}/${String(id)}`;

/** The staff vote on something from the Workshop. */
export const WORKSHOP_VOTE: VoteKind = {
	model: WorkshopReviewModel as unknown as VoteModel,
	notVoter:
		"You can't vote on this: you made it, or you joined staff after the vote opened.",
	type: "workshop-review",
};

export interface ReviewRow extends OpenVote {
	changedAt?: Date | null;
	changeNote?: string | null;
	creatorId?: ObjectId | null;
	kind: WorkshopReviewKind;
	proposal?: unknown;
	proposedById?: ObjectId | null;
	revision: number;
	status: "closed" | "open";
	subjectId: ObjectId;
	title: string;
	votes: {
		choice: string;
		createdAt: Date;
		reason: string;
		voterId: ObjectId;
	}[];
}

/** "Mission: Oil Rush", how messages and the staff log name a vote. */
export const reviewName = (doc: Pick<ReviewRow, "kind" | "title">): string =>
	`${WORKSHOP_REVIEW_KIND_TEXT[doc.kind]}: ${doc.title}`;

export const countVotes = (votes: readonly { choice: string }[]) => {
	const accept = votes.filter((v) => v.choice === "accept").length;
	return { accept, decline: votes.length - accept };
};

/** "2 to accept, 1 to decline". */
export const votesText = (votes: readonly { choice: string }[]): string => {
	const { accept, decline } = countVotes(votes);
	return `${accept} to accept, ${decline} to decline`;
};

export const findOpenReviewOf = (
	subjectId: Id,
	session?: Session
): Promise<ReviewRow | null> =>
	WorkshopReviewModel.findOne({ status: "open", subjectId })
		.session(session ?? null)
		.lean<ReviewRow>()
		.exec();

export interface OpenReviewInput {
	/** Who made it. Never a voter. */
	creatorId: Id;
	kind: WorkshopReviewKind;
	proposal?: unknown;
	/** Left out when the vote is its own subject (a balance change). */
	subjectId?: Id;
	title: string;
}

/**
 * Put something to the staff vote and tell every voter. One open vote per
 * subject: a second one is refused by the unique index, so the vote already
 * running is returned instead.
 */
export async function openWorkshopReview(
	input: OpenReviewInput,
	now: Date,
	session: Session
): Promise<string> {
	const running = input.subjectId
		? await findOpenReviewOf(input.subjectId, session)
		: null;
	if (running) {
		return String(running._id);
	}
	const who = await votersWithout([input.creatorId], session);
	const open = openVoteFields(
		who.voters,
		await getWorkshopReviewSettings(session),
		now
	);
	const _id = new mongoose.Types.ObjectId();
	const title = input.title.trim().slice(0, 200) || "Untitled";
	await WorkshopReviewModel.create(
		[
			{
				...open,
				_id,
				creatorId: input.creatorId,
				kind: input.kind,
				proposal: input.proposal ?? null,
				subjectId: input.subjectId ?? _id,
				title,
			},
		],
		{ session }
	);
	await tellVoteOpened(
		WORKSHOP_VOTE,
		who,
		{
			ask: "Vote to accept or decline it.",
			href: workshopReviewHref(_id),
			required: open.required,
			what: `${reviewName({ kind: input.kind, title })}.`,
		},
		session
	);
	return String(_id);
}

/**
 * What goes live changed: the votes given so far were for something else, so
 * they are cleared and those voters are asked again. No-op without an open
 * vote. `proposal` is left as it is unless the change brings one (null: back
 * to "as submitted").
 */
export async function changeWorkshopReview(
	subjectId: Id,
	change: {
		by: Id;
		/** What changed, for the vote's page: "The price or destination changed." */
		note: string;
		proposal?: unknown;
		title?: string;
	},
	now: Date,
	session: Session
): Promise<ReviewRow | null> {
	const before = await WorkshopReviewModel.findOneAndUpdate(
		{ status: "open", subjectId },
		{
			$inc: { revision: 1 },
			$set: {
				changedAt: now,
				changeNote: change.note,
				votes: [],
				...(change.proposal === undefined
					? {}
					: {
							proposal: change.proposal,
							proposedById: change.proposal === null ? null : change.by,
						}),
				...(change.title ? { title: change.title.trim().slice(0, 200) } : {}),
			},
		},
		{ returnDocument: "before", session }
	).lean<ReviewRow>();
	if (!before) {
		return null;
	}
	await notifyEach(
		before.votes.map((v) => v.voterId),
		{
			href: workshopReviewHref(before._id),
			message: `${reviewName(before)}. ${change.note} The votes on it were cleared, so please vote again.`,
			title: "Vote again: it changed",
			type: "workshop-review.changed",
		},
		session,
		change.by
	);
	return before;
}

/**
 * End the open vote with nothing to decide (taken back, sent back for
 * changes, removed). Tells the staff who voted. No-op without an open vote.
 */
export async function voidWorkshopReview(
	subjectId: Id,
	note: string,
	now: Date,
	session: Session,
	by: StaffActor | null = null
): Promise<void> {
	const doc = await findOpenReviewOf(subjectId, session);
	if (!doc) {
		return;
	}
	await closeVoteRow(
		WORKSHOP_VOTE,
		doc._id,
		{ by, note, outcome: "void", override: false },
		now,
		session
	);
	await notifyEach(
		doc.votes.map((v) => v.voterId),
		{
			href: workshopReviewHref(doc._id),
			message: `${reviewName(doc)}. The vote ended without a decision. ${note}`,
			title: "Staff vote closed",
			type: "workshop-review.void",
		},
		session,
		by?.id
	);
}
