// Watching a category (#1232): its new threads notify the player. One row per
// (player, category); replies in those threads stay up to the thread's own
// level (./notify-level.ts).
import type {
	CategoryWatchResponse,
	WatchedCategories,
} from "@hype/contracts/forum";
import { ForumCategoryWatchModel } from "@hype/db";

import { blockersAmong } from "../social/block-checks";
import { isDuplicateKey } from "./errors";
import { type ObjectId, Types } from "./mongo";
import { notifyForum, quote } from "./notify";
import { findCategory, type Viewer } from "./shared";

/** GET /categories/watching. */
export async function watchedCategories(
	viewer: Pick<Viewer, "id">
): Promise<WatchedCategories> {
	const rows = await ForumCategoryWatchModel.find({
		userId: new Types.ObjectId(viewer.id),
	})
		.select({ categoryId: 1 })
		.lean();
	return { ids: rows.map((row) => String(row.categoryId)) };
}

/** PUT /categories/:id/watch: an explicit state, safe to retry. */
export async function setCategoryWatch(
	viewer: Pick<Viewer, "id">,
	param: string,
	watching: boolean
): Promise<CategoryWatchResponse> {
	const category = await findCategory(param);
	const own = {
		categoryId: category._id,
		userId: new Types.ObjectId(viewer.id),
	};
	if (!watching) {
		await ForumCategoryWatchModel.deleteOne(own);
		return { watching };
	}
	try {
		await ForumCategoryWatchModel.updateOne(
			own,
			{ $setOnInsert: { createdAt: new Date() } },
			{ upsert: true }
		);
	} catch (error) {
		// Another request of theirs made the row first.
		if (!isDuplicateKey(error)) {
			throw error;
		}
	}
	return { watching };
}

/**
 * A new thread, for who watches one of its categories: once each, however
 * many of them they watch. Not the author, who `skip` names, or who blocked
 * the author (#216). One with a poll says so here, so they get no second
 * notification about the poll (#262).
 */
export async function notifyCategoryWatchers(thread: {
	authorId: ObjectId;
	authorName: string;
	poll: boolean;
	skip: readonly ObjectId[];
	tagIds: ObjectId[];
	threadId: ObjectId | string;
	title: string;
}): Promise<void> {
	if (thread.tagIds.length === 0) {
		return;
	}
	const watchers = await ForumCategoryWatchModel.distinct("userId", {
		categoryId: { $in: thread.tagIds },
		userId: { $nin: [thread.authorId, ...thread.skip] },
	});
	const blockers = await blockersAmong(thread.authorId, watchers);
	const what = thread.poll ? "poll" : "thread";
	await notifyForum(
		watchers
			.filter((id) => !blockers.has(String(id)))
			.map((recipientId) => ({
				message: `${thread.authorName} posted a ${what} in a category you watch: "${quote(thread.title)}"`,
				recipientId,
				senderId: thread.authorId,
				threadId: thread.threadId,
				title: thread.poll ? "New Poll" : "New Thread",
				type: "forum.category.thread",
			}))
	);
}
