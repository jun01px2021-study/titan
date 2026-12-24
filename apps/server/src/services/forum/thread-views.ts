// Thread insights, the counting side (#1213): a read of a forum thread is one
// ForumThreadInsight row per reader and UTC day, signed in or out, like post
// views (../social/post-views.ts). The author's own reads and bots don't
// count. A signed-in reader's first read ever also stays the legacy unique
// view (ForumView, viewCount, +5 trending) of ./threads.ts, and every read of
// theirs starts the count of new replies again (#1231, ./read-state.ts). What
// the author and staff see is in ./thread-insights.ts.
import { FollowModel, ForumThreadInsightModel } from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import {
	isBotAgent,
	type Reader,
	readerKey,
	utcDay,
} from "../social/post-views";
import { Types } from "./mongo";
import { markRead } from "./read-state";
import { findThread, type ThreadDoc } from "./shared";
import { recordView } from "./threads";

const HOUR_MS = 3_600_000;

export type { Reader } from "../social/post-views";

/** Writes today's row for this reader unless there is one; true when new. */
export async function recordDailyThreadView(
	thread: Pick<ThreadDoc, "_id" | "authorId" | "createdAt">,
	reader: Reader,
	now = new Date()
): Promise<boolean> {
	const own =
		reader.viewer !== null && String(thread.authorId) === reader.viewer.id;
	const day = utcDay(now);
	const viewer = readerKey(reader, day);
	if (own || !viewer || !thread.authorId) {
		return false;
	}
	const follower = reader.viewer
		? Boolean(
				await FollowModel.exists({
					followeeId: thread.authorId,
					followerId: new Types.ObjectId(reader.viewer.id),
				})
			)
		: false;
	const createdAt = new Date(thread.createdAt ?? now);
	try {
		const result = await ForumThreadInsightModel.updateOne(
			{ day, threadId: thread._id, viewer },
			{
				$setOnInsert: {
					ageH: Math.max(
						0,
						Math.floor((now.getTime() - createdAt.getTime()) / HOUR_MS)
					),
					authorId: thread.authorId,
					createdAt: now,
					follower,
					...(reader.viewer
						? { userId: new Types.ObjectId(reader.viewer.id) }
						: {}),
				},
			},
			{ upsert: true }
		);
		return result.upsertedCount > 0;
	} catch (error) {
		// Two tabs counting the same thread at once: the other one counted it.
		if (isDuplicateKeyError(error)) {
			return false;
		}
		throw error;
	}
}

/**
 * POST /threads/:id/view: the thread page loaded. Counts today's read for
 * insights, and a signed-in reader's first read ever as the legacy view.
 * What they had not read yet is read from now on (#1231).
 */
export async function recordThreadView(
	param: string,
	reader: Reader,
	now = new Date()
): Promise<{ counted: boolean; daily: boolean }> {
	if (isBotAgent(reader.agent)) {
		return { counted: false, daily: false };
	}
	const thread = await findThread(param);
	const [legacy, daily] = await Promise.all([
		reader.viewer
			? recordView({ id: reader.viewer.id, role: reader.viewer.role }, param)
			: { counted: false },
		recordDailyThreadView(thread, reader, now),
		reader.viewer ? markRead(thread._id, reader.viewer.id, now) : null,
	]);
	return { counted: legacy.counted, daily };
}
