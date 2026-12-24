// The staff queue of community votes (#393): what no moderator has accepted or
// closed yet, oldest first. A vote whose time ran out still waits here.
import type { CommunityVoteQueueResponse } from "@hype/contracts/community-votes";
import { type VoteCategory, VoteModel } from "@hype/db";
import { cursorFilter, cursorPage } from "@hype/db/lib/pagination";

import { authorOf, deletedFilter, loadAuthors } from "./common";
import { categoryFilter, tallyRowsByVote } from "./vote-queries";
import { categoryOf, isExpired, summarizeTally } from "./vote-rules";

/** Not reviewed yet; the oldest votes may have no result stored. */
const pendingFilter = (): Record<string, unknown> => ({
	...deletedFilter(false),
	result: { $in: ["pending", null] },
});

/** For the count beside the staff menu entry. */
export const countPendingVotes = (): Promise<number> =>
	VoteModel.countDocuments(pendingFilter()).exec();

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
	const [authors, tallies] = await Promise.all([
		loadAuthors(page.items.map((v) => v.userId)),
		tallyRowsByVote(page.items.map((v) => v._id)),
	]);
	const now = Date.now();
	return {
		items: page.items.map((v) => {
			const id = String(v._id);
			const author = authorOf(authors, v.userId);
			return {
				author: {
					avatar: author.avatar || null,
					id: author.id,
					name: author.name,
					steamId: author.steamId,
				},
				category: categoryOf(v),
				createdAt: v.createdAt.toISOString(),
				endsAt: v.endsAt?.toISOString() ?? null,
				expired: isExpired(v, now),
				id,
				title: v.title,
				votes: summarizeTally([], tallies.get(id) ?? []).votes,
			};
		}),
		nextCursor: page.nextCursor,
	};
}
