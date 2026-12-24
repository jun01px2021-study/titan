// How loud a thread is for one player (#1232). Watching is a
// ForumSubscription row (legacy subscribe_thread.php): every reply notifies.
// Normal: replies to you and mentions only. Muted: nothing (./notify.ts leaves
// them out). A level the player picked themselves (ForumThreadPref) stays when
// they reply; without one, a reply starts watching, as on the old site.
import type {
	ForumNotifyLevel,
	NotifyLevelResponse,
} from "@hype/contracts/forum";
import { ForumSubscriptionModel, ForumThreadPrefModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { type ClientSession, type ObjectId, Types } from "./mongo";
import { findThread, type Viewer } from "./shared";

/** What the player set, or what they get without setting anything. */
export async function notifyLevelOf(
	threadId: ObjectId,
	viewer: Pick<Viewer, "id">
): Promise<ForumNotifyLevel> {
	const own = { threadId, userId: new Types.ObjectId(viewer.id) };
	const [pref, subscribed] = await Promise.all([
		ForumThreadPrefModel.findOne(own).select({ level: 1 }).lean(),
		ForumSubscriptionModel.exists(own),
	]);
	if (pref) {
		return pref.level;
	}
	return subscribed ? "watching" : "normal";
}

const subscribe = (
	own: { threadId: ObjectId; userId: ObjectId },
	session?: ClientSession | null
) =>
	ForumSubscriptionModel.updateOne(
		own,
		{ $setOnInsert: { createdAt: new Date() } },
		{ session: session ?? undefined, upsert: true }
	);

/** A reply watches its thread, unless the player set a level themselves. */
export async function ensureSubscribed(
	threadId: ObjectId,
	userId: ObjectId,
	session?: ClientSession | null
): Promise<void> {
	const own = { threadId, userId };
	const picked = await ForumThreadPrefModel.exists(own).session(
		session ?? null
	);
	if (!picked) {
		await subscribe(own, session);
	}
}

async function saveLevel(
	threadId: ObjectId,
	viewer: Pick<Viewer, "id">,
	level: ForumNotifyLevel
): Promise<void> {
	const own = { threadId, userId: new Types.ObjectId(viewer.id) };
	await withTransaction(async (session) => {
		if (level === "watching") {
			await ForumThreadPrefModel.deleteOne(own, { session });
			await subscribe(own, session);
			return;
		}
		await ForumSubscriptionModel.deleteOne(own, { session });
		await ForumThreadPrefModel.updateOne(
			own,
			{ $set: { level, updatedAt: new Date() } },
			{ session, upsert: true }
		);
	});
}

/** PUT /threads/:id/notify-level: the picker on the thread page. */
export async function setNotifyLevel(
	viewer: Viewer,
	param: string,
	level: ForumNotifyLevel
): Promise<NotifyLevelResponse> {
	const thread = await findThread(param);
	await saveLevel(thread._id, viewer, level);
	return { level, subscribed: level === "watching" };
}

/**
 * Toggle (legacy subscribe_thread.php → 'subscribed' | 'unsubscribed'), or set
 * an explicit state when `desired` is given (PUT — safe to retry). Off never
 * turns a muted thread's replies back on.
 */
export async function toggleSubscription(
	viewer: Viewer,
	param: string,
	desired?: boolean
): Promise<{ subscribed: boolean }> {
	const thread = await findThread(param);
	const level = await notifyLevelOf(thread._id, viewer);
	const subscribed = desired ?? level !== "watching";
	if (subscribed) {
		await saveLevel(thread._id, viewer, "watching");
	} else if (level !== "muted") {
		await saveLevel(thread._id, viewer, "normal");
	}
	return { subscribed };
}
