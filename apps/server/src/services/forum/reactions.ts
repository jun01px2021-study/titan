// Emote reactions on threads (legacy react_thread.php) and on replies (#1235):
// one set of rules for both. Adding notifies the author once a day per player
// and pays the daily react reward (2 gems). Archived and locked threads keep
// their reactions, and those of their replies, read-only.
import type {
	ReactionGroup,
	ToggleReactionResponse,
} from "@hype/contracts/forum";
import {
	FORUM_SCORE,
	ForumCommentReactionModel,
	ForumReactionModel,
	ForumThreadModel,
	NotificationModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import { blockersAmong } from "../social/block-checks";
import { assertNotArchived } from "./archive";
import { findComment, isShown } from "./comment-likes";
import { emoteExists } from "./emotes";
import { commentNotFound, ForumError, isDuplicateKey } from "./errors";
import { type ClientSession, type ObjectId, Types } from "./mongo";
import { type ForumNotificationInput, notifyForum, quote } from "./notify";
import { replyReactions, threadReactions } from "./reaction-groups";
import { claimDailyForumReward } from "./rewards";
import { findThread, type ThreadDoc, type Viewer } from "./shared";

/** One "reacted to your …" per player and thread or reply in this time. */
export const REACTION_NOTIFY_WINDOW_MS = 86_400_000;

type Reactor = Viewer & { name?: string };

/** One player's one emote on a thread or a reply. */
interface Reaction {
	add: (session: ClientSession) => Promise<void>;
	exists: (session: ClientSession) => Promise<boolean>;
	/** Everyone's reactions there, as the answer shows them. */
	groups: () => Promise<ReactionGroup[]>;
	/** What its author is told. */
	note: ForumNotificationInput;
	/** False: it was not there. */
	remove: (session: ClientSession) => Promise<boolean>;
}

/** Archived and locked threads take no reactions, and no awards (#172). */
export function assertOpen(
	thread: ThreadDoc,
	lockedText = "This thread is locked. Its reactions can no longer be changed."
): void {
	assertNotArchived(thread);
	if (thread.locked) {
		throw new ForumError(403, "THREAD_LOCKED", lockedText);
	}
}

async function assertEmote(id: string): Promise<void> {
	if (!(await emoteExists(id))) {
		throw new ForumError(400, "INVALID_EMOTE", "Unknown emote.");
	}
}

/** Tells the author, unless they blocked the player or heard it today. */
async function notifyAuthor(
	note: ForumNotificationInput,
	userId: ObjectId,
	session: ClientSession
): Promise<void> {
	if (String(note.recipientId) === String(userId)) {
		return;
	}
	const told = await NotificationModel.exists({
		// Reads only the author's recent notifications, not all of them.
		createdAt: { $gte: new Date(Date.now() - REACTION_NOTIFY_WINDOW_MS) },
		"payload.commentId": note.commentId ? String(note.commentId) : null,
		"payload.threadId": String(note.threadId),
		recipientId: note.recipientId,
		senderId: userId,
		type: note.type,
	}).session(session);
	if (told) {
		return;
	}
	const blockers = await blockersAmong(userId, [note.recipientId]);
	if (blockers.size === 0) {
		await notifyForum([note], session);
	}
}

/**
 * Sets a reaction to `desired`, or toggles it when that is left out. Pays and
 * notifies only when one is added.
 */
async function setReaction(
	reaction: Reaction,
	userId: ObjectId,
	desired: boolean | undefined
): Promise<ToggleReactionResponse> {
	const outcome = await withTransaction(async (session) => {
		if (desired === true) {
			if (await reaction.exists(session)) {
				return { reacted: true, reward: null };
			}
		} else if ((await reaction.remove(session)) || desired === false) {
			return { reacted: false, reward: null };
		}
		await reaction.add(session);
		await notifyAuthor(reaction.note, userId, session);
		const reward = await claimDailyForumReward(userId, "forumReact", {
			refId: String(reaction.note.commentId ?? reaction.note.threadId),
			session,
		});
		return { reacted: true, reward };
	}).catch((error: unknown) => {
		if (isDuplicateKey(error)) {
			return { reacted: true, reward: null };
		}
		throw error;
	});
	return { ...outcome, reactions: await reaction.groups() };
}

/**
 * Toggle an emote reaction on a thread. Adding: +0.1 score. Removing reverts
 * the score, so toggling can no longer inflate trending (legacy added 0.1
 * every call).
 */
export async function toggleReaction(
	viewer: Reactor,
	param: string,
	emoteId: string,
	/** Explicit target state (PUT — safe to retry); omitted → toggle. */
	desired?: boolean
): Promise<ToggleReactionResponse> {
	const thread = await findThread(param);
	assertOpen(thread);
	await assertEmote(emoteId);
	const userId = new Types.ObjectId(viewer.id);
	const key = {
		emoteId: new Types.ObjectId(emoteId),
		threadId: thread._id,
		userId,
	};
	const count = async (by: 1 | -1, session: ClientSession) => {
		await ForumThreadModel.updateOne(
			{ _id: thread._id },
			{ $inc: { reactionCount: by, score: by * FORUM_SCORE.reaction } },
			{ session }
		);
	};
	return setReaction(
		{
			add: async (session) => {
				await ForumReactionModel.create([key], { session });
				await count(1, session);
			},
			exists: async (session) =>
				Boolean(await ForumReactionModel.exists(key).session(session)),
			groups: () => threadReactions(thread._id, viewer.id),
			note: {
				message: `${viewer.name ?? "Someone"} reacted to your thread: "${quote(thread.title)}"`,
				recipientId: thread.authorId,
				senderId: userId,
				threadId: thread._id,
				title: "New Reaction",
				type: "forum.reaction",
			},
			remove: async (session) => {
				const removed = await ForumReactionModel.deleteOne(key, { session });
				if (removed.deletedCount === 0) {
					return false;
				}
				await count(-1, session);
				return true;
			},
		},
		userId,
		desired
	);
}

/**
 * Sets an emote reaction on a reply, at any depth (#1235). A deleted reply,
 * or one under a deleted comment, takes none.
 */
export async function setReplyReaction(
	viewer: Reactor,
	commentId: string,
	emoteId: string,
	reacted: boolean
): Promise<ToggleReactionResponse> {
	const comment = await findComment(commentId);
	if (!(await isShown(comment))) {
		throw commentNotFound();
	}
	assertOpen(await findThread(String(comment.threadId)));
	await assertEmote(emoteId);
	const userId = new Types.ObjectId(viewer.id);
	const key = {
		commentId: comment._id,
		emoteId: new Types.ObjectId(emoteId),
		userId,
	};
	return setReaction(
		{
			add: async (session) => {
				await ForumCommentReactionModel.create([key], { session });
			},
			exists: async (session) =>
				Boolean(await ForumCommentReactionModel.exists(key).session(session)),
			groups: async () =>
				(await replyReactions([comment._id], viewer.id)).get(
					String(comment._id)
				) ?? [],
			note: {
				commentId: comment._id,
				message: `${viewer.name ?? "Someone"} reacted to your reply: "${quote(comment.message)}"`,
				recipientId: comment.authorId,
				senderId: userId,
				threadId: comment.threadId,
				title: "New Reaction",
				type: "forum.reaction",
			},
			remove: async (session) => {
				const removed = await ForumCommentReactionModel.deleteOne(key, {
					session,
				});
				return removed.deletedCount > 0;
			},
		},
		userId,
		reacted
	);
}
