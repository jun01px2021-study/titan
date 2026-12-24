// How many of each award posts and forum threads have (#172). Read together
// for a whole page of them, never one by one. Kept free of the other social
// services: the feed and the forum lists both import it.
import { AWARDS, type AwardCount, type AwardId } from "@hype/contracts/awards";
import { ContentAwardModel, DELETED, type mongoose } from "@hype/db";

import type { PostLean } from "./post-fields";

type ObjectId = mongoose.Types.ObjectId;

/** Only what a player wrote takes awards: no system, news or removed post. */
export const takesAwards = (
	post: Pick<PostLean, "authorId" | "deleted" | "kind">
): boolean =>
	post.kind === "user" &&
	Boolean(post.authorId) &&
	(post.deleted ?? DELETED.visible) === DELETED.visible;

/** The awards of these posts or threads by id, cheapest first. */
export async function loadAwardCounts(
	ids: readonly ObjectId[]
): Promise<Map<string, AwardCount[]>> {
	const result = new Map<string, AwardCount[]>();
	if (ids.length === 0) {
		return result;
	}
	const rows = await ContentAwardModel.aggregate<{
		_id: { award: AwardId; targetId: ObjectId };
		count: number;
	}>([
		{ $match: { targetId: { $in: [...ids] } } },
		{
			$group: {
				_id: { award: "$award", targetId: "$targetId" },
				count: { $sum: 1 },
			},
		},
	]);
	for (const { id: award } of AWARDS) {
		for (const row of rows) {
			if (row._id.award === award) {
				const key = String(row._id.targetId);
				const counts = result.get(key) ?? [];
				counts.push({ award, count: row.count });
				result.set(key, counts);
			}
		}
	}
	return result;
}

/** The awards of one post or thread. */
export async function awardCountsOf(id: ObjectId): Promise<AwardCount[]> {
	return (await loadAwardCounts([id])).get(String(id)) ?? [];
}
