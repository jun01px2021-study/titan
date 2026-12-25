// The staff queue of community votes (#393): what no moderator has accepted or
// closed yet, oldest first. A vote whose time ran out still waits here.
import type { CommunityVoteQueueResponse } from "@hype/contracts/community-votes";
import { VoteBetPoolModel, type VoteCategory, VoteModel } from "@hype/db";
import { cursorFilter, cursorPage } from "@hype/db/lib/pagination";

import { renderContentMarkdown } from "../core/format";
import { authorOf, deletedFilter, loadAuthors, type ObjectId } from "./common";
import { categoryFilter, optionsByVote, tallyRowsByVote } from "./vote-queries";
import {
	categoryOf,
	isExpired,
	resultRows,
	summarizeTally,
	voteText,
} from "./vote-rules";

/** Not reviewed yet; the oldest votes may have no result stored. */
const pendingFilter = (): Record<string, unknown> => ({
	...deletedFilter(false),
	result: { $in: ["pending", null] },
});

/** For the count beside the staff menu entry. */
export const countPendingVotes = (): Promise<number> =>
	VoteModel.countDocuments(pendingFilter()).exec();

/** Votes players can bet on now: staff bet too, so nobody reads the results. */
async function openBetVotes(voteIds: ObjectId[]): Promise<Set<string>> {
	const ids = await VoteBetPoolModel.distinct("voteId", {
		status: "open",
		voteId: { $in: voteIds },
	});
	return new Set(ids.map(String));
}

export async function listPendingVotes({
	category,
	cursor,
	limit,
}: {
	category?: VoteCategory;
	cursor?: string;
	limit: number;
}): Promise<CommunityVoteQueueResponse> {
	const docs = await VoteModel.find({
		...pendingFilter(),
		...categoryFilter(category),
		...cursorFilter(cursor, "createdAt", 1),
	})
		.sort("createdAt _id")
		.limit(limit + 1)
		.lean();
	const page = cursorPage(docs, limit, (v) => ({ id: v._id, v: v.createdAt }));
	const ids = page.items.map((v) => v._id);
	const [authors, options, tallies, betsOpen] = await Promise.all([
		loadAuthors(page.items.map((v) => v.userId)),
		optionsByVote(ids),
		tallyRowsByVote(ids),
		openBetVotes(ids),
	]);
	const now = Date.now();
	return {
		items: page.items.map((v) => {
			const id = String(v._id);
			const author = authorOf(authors, v.userId);
			const opts = options.get(id) ?? [];
			const tally = summarizeTally(opts, tallies.get(id) ?? []);
			const expired = isExpired(v, now);
			return {
				author: {
					avatar: author.avatar || null,
					id: author.id,
					name: author.name,
					steamId: author.steamId,
				},
				category: categoryOf(v),
				createdAt: v.createdAt.toISOString(),
				descriptionHtml: renderContentMarkdown(voteText(v, v.description)),
				endsAt: v.endsAt?.toISOString() ?? null,
				expired,
				id,
				options: opts.map((o) => ({ id: o.id, text: o.text })),
				results: betsOpen.has(id) && !expired ? null : resultRows(opts, tally),
				title: voteText(v, v.title),
				votes: tally.votes,
			};
		}),
		nextCursor: page.nextCursor,
	};
}
