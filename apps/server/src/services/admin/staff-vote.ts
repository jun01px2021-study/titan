// The staff vote itself, the same for bans (./ban-reviews.ts) and for the
// Workshop (../workshop-reviews/): who may vote, how many votes a side needs,
// one final vote per voter with a reason, one reminder, and the hand-over to
// root when a vote stalls. What a vote is about, its choices, its messages and
// what happens when it passes belong to the caller.
import {
	requiredVotes,
	STAFF_VOTE_DUE_DAYS,
	STAFF_VOTE_REMINDER_HOURS,
	type StaffVoteRules,
} from "@hype/contracts/staff-votes";
import type { mongoose } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import {
	activeStaff,
	notifyEach,
	type ReviewMessage,
	type StaffMember,
} from "./ban-review-notify";
import { AdminError } from "./errors";
import type { StaffActor } from "./logs";

type Session = mongoose.ClientSession;
type ObjectId = mongoose.Types.ObjectId;
type Id = string | ObjectId;

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** The fields of an open vote every kind has. */
export interface OpenVote {
	_id: ObjectId;
	dueAt: Date;
	eligibleIds: ObjectId[];
	escalatedAt?: Date | null;
	openedAt: Date;
	remindedAt?: Date | null;
	required: number;
	votes: { choice: string; voterId: ObjectId }[];
}

export type VoteModel = mongoose.Model<OpenVote & { status: string }>;

/** What one kind of vote brings: its collection and its words. */
export interface VoteKind {
	model: VoteModel;
	/** Why this staff member is not one of the voters. */
	notVoter: string;
	/** "ban-review", the start of its message types. */
	type: string;
}

/** The staff who may vote: everyone but the people the vote is about. */
export async function votersWithout(
	excluded: Iterable<Id | null | undefined>,
	session: Session
): Promise<{ staff: StaffMember[]; voters: StaffMember[] }> {
	const out = new Set([...excluded].flatMap((id) => (id ? [String(id)] : [])));
	const staff = await activeStaff(session);
	return { staff, voters: staff.filter((s) => !out.has(s.id)) };
}

/** The shared fields of a vote opening now, fixed for as long as it runs. */
export const openVoteFields = (
	voters: readonly StaffMember[],
	rules: StaffVoteRules,
	now: Date
) => ({
	dueAt: new Date(now.getTime() + STAFF_VOTE_DUE_DAYS * DAY_MS),
	eligibleIds: voters.map((s) => s.id),
	openedAt: now,
	required: requiredVotes(voters.length, rules),
});

/** Tell the voters; root instead when nobody else can vote. */
export async function tellVoteOpened(
	kind: VoteKind,
	who: { staff: readonly StaffMember[]; voters: readonly StaffMember[] },
	msg: { ask: string; href: string; required: number; what: string },
	session: Session
): Promise<void> {
	if (who.voters.length > 0) {
		await notifyEach(
			who.voters.map((s) => s.id),
			{
				href: msg.href,
				message: `${msg.what} ${msg.required} of ${who.voters.length} staff votes decide it. ${msg.ask}`,
				title: "Staff vote needed",
				type: `${kind.type}.opened`,
			},
			session
		);
		return;
	}
	await notifyEach(
		who.staff.filter((s) => s.root).map((s) => s.id),
		{
			href: msg.href,
			message: `${msg.what} No other staff member can vote on it, so root decides.`,
			title: "Staff vote needs root",
			type: `${kind.type}.root`,
		},
		session
	);
}

export const voteMissing = () =>
	new AdminError(404, "REVIEW_NOT_FOUND", "This case does not exist.");

export const voteClosed = () =>
	new AdminError(409, "REVIEW_CLOSED", "This case is already decided.");

async function voteRefusal(
	kind: VoteKind,
	id: Id,
	voterId: Id,
	session: Session
): Promise<AdminError> {
	const doc = await kind.model
		.findById(id)
		.select({ eligibleIds: 1, status: 1, votes: 1 })
		.session(session)
		.lean<Pick<OpenVote, "eligibleIds" | "votes"> & { status: string }>();
	if (!doc) {
		return voteMissing();
	}
	if (doc.status !== "open") {
		return voteClosed();
	}
	if (doc.votes.some((v) => String(v.voterId) === String(voterId))) {
		return new AdminError(
			409,
			"ALREADY_VOTED",
			"You have already voted on this case."
		);
	}
	return new AdminError(403, "NOT_A_VOTER", kind.notVoter);
}

/**
 * Add the actor's vote to an open vote, inside the caller's transaction. One
 * vote per voter, final. Two last votes at the same moment write the same
 * row, so one of them runs again and finds the vote closed. Throws when the
 * actor may not vote (any more).
 */
export async function pushVote<T>(
	kind: VoteKind,
	id: Id,
	actor: StaffActor,
	vote: { choice: string; reason: string } & Record<string, unknown>,
	now: Date,
	session: Session
): Promise<T> {
	const doc = await kind.model
		.findOneAndUpdate(
			{
				_id: id,
				eligibleIds: actor.id,
				status: "open",
				"votes.voterId": { $ne: actor.id },
			},
			{ $push: { votes: { ...vote, createdAt: now, voterId: actor.id } } },
			{ returnDocument: "after", session }
		)
		.lean<T>();
	if (!doc) {
		throw await voteRefusal(kind, id, actor.id, session);
	}
	return doc;
}

/** The first of `choices` that has the votes it needs, or null. */
export const sideReached = <C extends string>(
	doc: Pick<OpenVote, "required" | "votes">,
	choices: readonly C[]
): C | null =>
	doc.required > 0
		? (choices.find(
				(c) => doc.votes.filter((v) => v.choice === c).length >= doc.required
			) ?? null)
		: null;

/** Mark an open vote closed. Throws 409 when someone closed it first. */
export async function closeVoteRow(
	kind: VoteKind,
	id: Id,
	end: {
		by: StaffActor | null;
		note: string | null;
		outcome: string;
		override: boolean;
	},
	now: Date,
	session: Session,
	extra: Record<string, unknown> = {}
): Promise<void> {
	const res = await kind.model.updateOne(
		{ _id: id, status: "open" },
		{
			$set: {
				...extra,
				closingNote: end.note,
				decidedAt: now,
				decidedById: end.by?.id ?? null,
				outcome: end.outcome,
				override: end.override,
				status: "closed",
			},
		},
		{ session }
	);
	if (res.modifiedCount === 0) {
		throw voteClosed();
	}
}

/** Open votes the viewer still has to vote on (the staff queue count). */
export const countMyOpenVotes = (
	kind: VoteKind,
	viewerId: Id
): Promise<number> =>
	kind.model
		.countDocuments({
			eligibleIds: viewerId,
			status: "open",
			"votes.voterId": { $ne: viewerId },
		})
		.exec();

type VoteNews = Omit<ReviewMessage, "type">;

/**
 * Hourly care of one open vote: hand it to root once when it is overdue, or
 * remind the voters who have not voted, once.
 */
export async function careForVote(
	kind: VoteKind,
	doc: OpenVote,
	news: { overdue: () => VoteNews; reminder: () => VoteNews },
	now: Date
): Promise<"escalated" | "reminded" | null> {
	/** Mark the step done, so only one run of the job sends its messages. */
	const once = (field: "escalatedAt" | "remindedAt", session: Session) =>
		kind.model
			.updateOne(
				{ _id: doc._id, [field]: null, status: "open" },
				{ $set: { [field]: now } },
				{ session }
			)
			.then((res) => res.modifiedCount > 0);
	if (!doc.escalatedAt && doc.dueAt.getTime() <= now.getTime()) {
		await withTransaction(async (session) => {
			if (!(await once("escalatedAt", session))) {
				return;
			}
			const root = (await activeStaff(session)).filter((s) => s.root);
			await notifyEach(
				root.map((s) => s.id),
				{ ...news.overdue(), type: `${kind.type}.overdue` },
				session
			);
		});
		return "escalated";
	}
	const remindAt = doc.openedAt.getTime() + STAFF_VOTE_REMINDER_HOURS * HOUR_MS;
	if (!doc.remindedAt && remindAt <= now.getTime()) {
		const voted = new Set(doc.votes.map((v) => String(v.voterId)));
		await withTransaction(async (session) => {
			if (!(await once("remindedAt", session))) {
				return;
			}
			await notifyEach(
				doc.eligibleIds.filter((id) => !voted.has(String(id))),
				{ ...news.reminder(), type: `${kind.type}.reminder` },
				session
			);
		});
		return "reminded";
	}
	return null;
}
