// What staff see of the Workshop reviews (/admin/workshop-reviews): what goes
// live, every vote and every voter's reason, open to all staff.

import type {
	StaffVoteSort,
	StaffVoteStatus,
} from "@hype/contracts/staff-votes";
import {
	WORKSHOP_REVIEW_KINDS,
	type WorkshopReviewChoice,
	type WorkshopReviewDetail,
	type WorkshopReviewKind,
	type WorkshopReviewOutcome,
	type WorkshopReviewSummary,
} from "@hype/contracts/workshop-reviews";
import { type mongoose, ProfileModel, WorkshopReviewModel } from "@hype/db";
import { escapeRegex } from "@hype/db/lib/text";

import { countMyOpenVotes, voteMissing } from "../admin/staff-vote";
import {
	maybeVotePerson,
	stillToVote,
	votePerson,
} from "../admin/staff-vote-people";
import { profileQuery } from "../admin/user-query";
import { loadPeople, type PersonSummary } from "../support/people";
import { REVIEW_KINDS } from "./kinds";
import { countVotes, type ReviewRow, WORKSHOP_VOTE } from "./store";
import { isForRoot } from "./vote";

type ObjectId = mongoose.Types.ObjectId;
type Id = string | ObjectId;

interface Row extends ReviewRow {
	closingNote?: string | null;
	decidedAt?: Date | null;
	decidedById?: ObjectId | null;
	outcome?: WorkshopReviewOutcome | null;
	override?: boolean | null;
}

const LIST_LIMIT = 100;
const SEARCH_PEOPLE = 50;

export interface WorkshopReviewFilters {
	kind?: WorkshopReviewKind;
	q?: string;
	sort?: StaffVoteSort;
	/** Only the votes on this submission or suggestion. */
	subject?: string;
}

/** The votes a search finds: by title, or by who made it. */
async function searchFilter(q?: string): Promise<Record<string, unknown>> {
	const text = q?.trim();
	if (!text) {
		return {};
	}
	const people = await ProfileModel.find(profileQuery(text), { userId: 1 })
		.limit(SEARCH_PEOPLE)
		.lean<{ userId: ObjectId }[]>();
	return {
		$or: [
			{ title: { $options: "i", $regex: escapeRegex(text) } },
			{ creatorId: { $in: people.map((p) => p.userId) } },
		],
	};
}

function summary(
	row: Row,
	people: Map<string, PersonSummary>,
	viewerId: string
): WorkshopReviewSummary {
	const counts = countVotes(row.votes);
	const myVote = row.votes.find((v) => String(v.voterId) === viewerId);
	return {
		accept: counts.accept,
		canVote:
			row.status === "open" &&
			!myVote &&
			row.eligibleIds.some((id) => String(id) === viewerId),
		createdAt: row.openedAt.toISOString(),
		creator: maybeVotePerson(people, row.creatorId),
		decidedAt: row.decidedAt?.toISOString() ?? null,
		decline: counts.decline,
		dueAt: row.dueAt.toISOString(),
		eligible: row.eligibleIds.length,
		id: String(row._id),
		kind: row.kind,
		mine: String(row.creatorId) === viewerId,
		myVote: (myVote?.choice as WorkshopReviewChoice | undefined) ?? null,
		outcome: row.outcome ?? null,
		override: row.override === true,
		required: row.required,
		revision: row.revision,
		status: row.status,
		subjectHref: REVIEW_KINDS[row.kind].href(row),
		title: row.title,
	};
}

/**
 * GET /api/admin/workshop-reviews: open votes (oldest first) or the latest
 * decided ones (newest first), unless `sort` says otherwise.
 */
export async function listWorkshopReviews(
	viewerId: Id,
	status: StaffVoteStatus | undefined,
	{ kind, q, sort, subject }: WorkshopReviewFilters = {}
): Promise<{ items: WorkshopReviewSummary[] }> {
	const order = sort ?? (status === "open" ? "oldest" : "newest");
	const dir: 1 | -1 = order === "oldest" ? 1 : -1;
	const rows = await WorkshopReviewModel.find({
		kind: kind ?? { $in: WORKSHOP_REVIEW_KINDS },
		...(status ? { status } : {}),
		...(subject ? { subjectId: subject } : {}),
		...(await searchFilter(q)),
	})
		.sort({ openedAt: dir, _id: dir })
		.limit(LIST_LIMIT)
		.lean<Row[]>();
	const people = await loadPeople(
		rows.flatMap((r) => (r.creatorId ? [r.creatorId] : []))
	);
	return { items: rows.map((r) => summary(r, people, String(viewerId))) };
}

/** GET /api/admin/workshop-reviews/:id */
export async function getWorkshopReview(
	viewer: { id: Id; isRoot: boolean },
	id: Id,
	now = new Date()
): Promise<WorkshopReviewDetail> {
	const row = await WorkshopReviewModel.findById(id).lean<Row>();
	if (!row) {
		throw voteMissing();
	}
	const [people, subject] = await Promise.all([
		loadPeople(
			[
				...row.eligibleIds,
				row.creatorId,
				row.decidedById,
				row.proposedById,
			].flatMap((one) => (one ? [one] : []))
		),
		REVIEW_KINDS[row.kind].describe(row),
	]);
	const base = summary(row, people, String(viewer.id));
	return {
		...base,
		...subject,
		canDecide: viewer.isRoot && !base.mine && isForRoot(row, now),
		changedAt: row.changedAt?.toISOString() ?? null,
		changeNote: row.changeNote ?? null,
		closingNote: row.closingNote ?? null,
		decidedBy: maybeVotePerson(people, row.decidedById),
		proposedBy: maybeVotePerson(people, row.proposedById),
		subjectId: String(row.subjectId),
		votes: row.votes.map((v) => ({
			choice: v.choice as WorkshopReviewChoice,
			createdAt: v.createdAt.toISOString(),
			reason: v.reason,
			voter: votePerson(people, v.voterId),
		})),
		waitingOn: stillToVote(row, people),
	};
}

/** Open votes the viewer still has to vote on (the staff queue count). */
export const countMyWorkshopReviews = (viewerId: Id): Promise<number> =>
	countMyOpenVotes(WORKSHOP_VOTE, viewerId);
