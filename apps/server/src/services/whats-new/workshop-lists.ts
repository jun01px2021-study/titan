// What is new in the Workshop for one player (#1869): answers from staff and
// comments on what they sent in, and the votes they can still answer:
// community votes and changes of weapons and subtitles.
import {
	BalanceSuggestionModel,
	BalanceVoteModel,
	type mongoose,
	NotificationModel,
	REVIEW_RESULTS,
	type ReviewResult,
	VoteModel,
	VoteResultModel,
	WorkshopSubmissionModel,
} from "@hype/db";

import { isResolved } from "../workshop/vote-rules";
import { list, type NewItem, type NewList, oldestNews } from "./lists";
import { type NewsPlayer, newComments, userObjectId } from "./player-lists";

type Id = mongoose.Types.ObjectId;

/** The messages that say what staff decided about a submission. */
const ANSWERS = [
	"mission.submission_approved",
	"mission.submission_changes",
	"mission.submission_declined",
	"workshop.accepted",
	"workshop.closed",
];

async function newDecisions(userId: Id, since: Date): Promise<NewItem[]> {
	const rows = await NotificationModel.find(
		{ createdAt: { $gt: since }, recipientId: userId, type: { $in: ANSWERS } },
		{ createdAt: 1, "payload.workshopId": 1 }
	)
		.sort({ createdAt: -1 })
		.lean<{ createdAt: Date; payload?: { workshopId?: string } }[]>();
	return rows.flatMap(({ createdAt, payload }) =>
		payload?.workshopId ? [{ at: createdAt, id: payload.workshopId }] : []
	);
}

/** Your submissions with an answer or a comment, and missions sent back. */
export async function workshopNews(
	player: NewsPlayer,
	since: Date
): Promise<NewList> {
	const asOf = new Date();
	const userId = userObjectId(player.id);
	const mine = await WorkshopSubmissionModel.find(
		{ deleted: { $in: [false, null] }, userId },
		{ result: 1 }
	).lean<{ _id: Id; result: ReviewResult }[]>();
	if (mine.length === 0) {
		return { asOf, items: [] };
	}
	const [decisions, comments] = await Promise.all([
		newDecisions(userId, since),
		newComments(
			"workshop",
			mine.map((row) => row._id),
			userId,
			since
		),
	]);
	// A submission with both counts once, by the newer of the two. A removed one
	// has no card to lead to.
	const news = new Map(mine.map((row) => [String(row._id), [] as NewItem[]]));
	for (const item of [...decisions, ...comments]) {
		news.get(item.id)?.push(item);
	}
	return {
		asOf,
		items: [...news.values()].flatMap((found) =>
			found.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 1)
		),
		todo: mine
			.filter((row) => row.result === "changes")
			.map((row) => ({ id: String(row._id), kind: "mission-changes" })),
	};
}

/** Community votes that opened and still run (`isVotingOpen` as a query). */
const openVotes = list("votes", async (now) => {
	const rows = await VoteModel.find(
		{
			createdAt: { $gt: oldestNews(now), $lte: now },
			deleted: { $in: [false, null] },
			$or: [{ endsAt: null }, { endsAt: { $gt: now } }],
			result: { $nin: REVIEW_RESULTS.filter((result) => isResolved(result)) },
		},
		{ createdAt: 1, userId: 1 }
	).lean<{ _id: Id; createdAt: Date; userId: Id }[]>();
	return rows.map((row) => ({
		at: row.createdAt,
		by: String(row.userId),
		id: String(row._id),
	}));
});

/** The open votes this player has not answered. */
export async function newVotes(
	player: NewsPlayer,
	since: Date
): Promise<NewList> {
	const { asOf, items } = await openVotes();
	const recent = items.filter((item) => item.at > since);
	if (recent.length === 0) {
		return { asOf, items: [] };
	}
	const answered = await VoteResultModel.distinct("voteId", {
		userId: userObjectId(player.id),
		voteId: { $in: recent.map((item) => userObjectId(item.id)) },
	});
	const done = new Set(answered.map(String));
	return { asOf, items: recent.filter((item) => !done.has(item.id)) };
}

/**
 * Changes of weapons and subtitles that are open to votes. The id starts with
 * the list, so the page of one list can say what is new in the others.
 */
const openProposals = list("weapon-votes", async (now) => {
	const rows = await BalanceSuggestionModel.find(
		{
			closesAt: { $gt: now },
			createdAt: { $gt: oldestNews(now), $lte: now },
			status: "open",
		},
		{ createdAt: 1, list: 1, userId: 1 }
	).lean<{ _id: Id; createdAt: Date; list: string; userId: Id }[]>();
	return rows.map((row) => ({
		at: row.createdAt,
		by: String(row.userId),
		id: `${row.list}:${row._id}`,
	}));
});

const proposalOf = (id: string) => id.slice(id.indexOf(":") + 1);

/** The open proposals this player has not voted on. */
export async function newWeaponVotes(
	player: NewsPlayer,
	since: Date
): Promise<NewList> {
	const { asOf, items } = await openProposals();
	const recent = items.filter((item) => item.at > since);
	if (recent.length === 0) {
		return { asOf, items: [] };
	}
	const voted = await BalanceVoteModel.distinct("suggestionId", {
		suggestionId: { $in: recent.map(({ id }) => userObjectId(proposalOf(id))) },
		userId: userObjectId(player.id),
	});
	const done = new Set(voted.map(String));
	return {
		asOf,
		items: recent.filter(({ id }) => !done.has(proposalOf(id))),
	};
}
