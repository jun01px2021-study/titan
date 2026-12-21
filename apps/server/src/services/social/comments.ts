// Activity feed comments (load_comments, post_comment, delete_comment,
// like_comment) and the single-post participants sidebar.

import { COMMENT_MAX_LENGTH } from "@hype/contracts/social";
import {
	CommentLikeModel,
	CommentModel,
	DELETED,
	mongoose,
	PendingReplyModel,
	PostModel,
	PostSubscriptionModel,
	WITH_GUILD_ONLY,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import { cleanText } from "../../lib/sanitize";
import { mentionedUserIds } from "../core/mention-links";
import {
	guildPostAccess,
	guildPostAudience,
	inAudience,
} from "../guilds/post-access";
import { withFolds } from "../support/reported-comments";
import { announceReply } from "./announce";
import { assertNotBlocked, blockedIdsOf, notByBlocked } from "./block-checks";
import {
	type CommentLean,
	type FeedComment,
	type HeldReply,
	serializeComments,
	serializeHeld,
} from "./comment-serialize";
import { contentPlainSource } from "./content-text";
import { claimDaily, type DailyReward } from "./daily";
import {
	emptyContent,
	SocialError,
	socialForbidden,
	socialNotFound,
} from "./errors";
import { followeeIds } from "./follows";
import { isObjectIdString } from "./ids";
import { notify, notifyMentions, snippet } from "./notify";
import {
	recentlyNotified,
	retryOnDuplicate,
	setPostSubscription,
} from "./post-reactions";
import { getVisiblePost } from "./posts";
import {
	authorLabel,
	type DeleteOptions,
	deletedFields,
	isStaffRemoval,
	logStaffDelete,
	removalXp,
} from "./removal";
import { checkReply, replyRulesOf } from "./reply-rules";
import { isModerator, type Viewer } from "./viewer";

const { ObjectId } = mongoose.Types;
type ObjectIdT = mongoose.Types.ObjectId;
const validId = isObjectIdString;

/** Max subscribers notified per comment (legacy fan-out was unbounded). */
export const MAX_SUBSCRIBER_FANOUT = 500;

/* -------------------------------- comments -------------------------------- */

/**
 * The top-level comment a reply goes under: the one replied to, or, for a
 * reply to a reply, that one's own top-level comment (threads stay one
 * level deep, like Instagram's). It must be a visible comment on the post.
 */
async function replyRoot(
	postId: ObjectIdT,
	replyTo: string,
	viewerId: string
): Promise<ObjectIdT> {
	const target = validId(replyTo)
		? await CommentModel.findOne({
				_id: replyTo,
				deleted: DELETED.visible,
				postId,
			})
				.select("authorId replyToId")
				.lean()
		: null;
	if (!target) {
		throw socialNotFound("The comment you replied to is gone");
	}
	if (String(target.authorId) !== viewerId) {
		await assertNotBlocked(viewerId, target.authorId);
	}
	return target.replyToId ?? target._id;
}

type VisiblePost = Awaited<ReturnType<typeof getVisiblePost>>;

/**
 * Comments the viewer reported come folded (#201); those by players the
 * viewer blocked are left out (#216).
 */
const visibleComments = async (post: VisiblePost, viewer: Viewer | null) =>
	withFolds(
		"comment",
		await serializeComments(
			await CommentModel.find({
				deleted: DELETED.visible,
				postId: post._id,
				...notByBlocked("authorId", await blockedIdsOf(viewer?.id)),
			})
				.sort("createdAt _id")
				.limit(500)
				.lean(),
			viewer
		),
		viewer?.id ?? null
	);

/** Held replies the viewer may see: all for the post's author, else their own. */
async function heldRepliesOf(post: VisiblePost, viewer: Viewer | null) {
	if (!viewer) {
		return [];
	}
	const own = String(post.authorId) === viewer.id;
	const held = await PendingReplyModel.find({
		postId: post._id,
		...(own ? {} : { authorId: new ObjectId(viewer.id) }),
	})
		.sort("createdAt _id")
		.limit(200)
		.lean<HeldReply[]>();
	return serializeHeld(held, viewer);
}

/** load_comments.php: visible comments, oldest first. */
export async function listComments(postId: string, viewer: Viewer | null) {
	return visibleComments(await getVisiblePost(postId, viewer), viewer);
}

/**
 * GET /posts/:id/comments: the comments, then the replies held for approval
 * that the viewer may see, and what the viewer may do there (#788).
 */
export async function listCommentsPage(postId: string, viewer: Viewer | null) {
	const post = await getVisiblePost(postId, viewer);
	const [items, held, access, followed] = await Promise.all([
		visibleComments(post, viewer),
		heldRepliesOf(post, viewer),
		guildPostAccess(post, viewer),
		viewer ? followeeIds(new ObjectId(viewer.id)) : [],
	]);
	const writers = new Set(items.map((c) => c.author.id));
	return {
		/** Writers here the viewer follows: the Following filter (#790). */
		following: followed.map(String).filter((id) => writers.has(id)),
		items: [...items, ...held],
		rules: await replyRulesOf(
			post,
			viewer?.id ?? null,
			Boolean(viewer) && access === "write"
		),
	};
}

export interface AddCommentResult {
	comment: FeedComment;
	reward: DailyReward | null;
}

/** post_comment.php: comment, auto-subscribe, notify subscribers + mentions, daily reward. */
export async function addComment(
	viewer: Viewer & { steamId: string },
	postId: string,
	rawContent: string,
	/** The comment this one answers (see replyRoot). */
	replyTo?: string
): Promise<AddCommentResult> {
	const content = cleanText(rawContent, COMMENT_MAX_LENGTH);
	if (!content) {
		throw emptyContent();
	}
	const post = await getVisiblePost(postId, viewer, "write");
	// The post's reply setting (#788): refused, or held for its author.
	const { awaitsApproval } = await checkReply(post, viewer.id);
	const replyToId = replyTo
		? await replyRoot(post._id, replyTo, viewer.id)
		: undefined;
	if (awaitsApproval) {
		return {
			comment: await holdReply(viewer, post, content, replyToId),
			reward: null,
		};
	}
	const { comment, reward } = await publishComment(viewer, post, content, {
		replyToId,
	});
	const [serialized] = await serializeComments([comment], viewer);
	if (!serialized) {
		throw new Error("Comment serialisation failed");
	}
	return { comment: serialized, reward };
}

/** Keeps a reply for the post author's approval and tells them (#788). */
async function holdReply(
	viewer: Viewer & { steamId: string },
	post: VisiblePost,
	content: string,
	replyToId: ObjectIdT | undefined
): Promise<FeedComment> {
	const [held] = await PendingReplyModel.create([
		{
			authorId: new ObjectId(viewer.id),
			authorSteamId: viewer.steamId,
			message: content,
			postId: post._id,
			...(replyToId ? { replyToId } : {}),
		},
	]);
	if (!held) {
		throw new Error("Reply not held");
	}
	if (post.authorId) {
		await notify([
			{
				message: `${viewer.name} wants to reply: "${snippet(content)}"`,
				payload: {
					href: `/activity/${String(post._id)}#comments`,
					postId: String(post._id),
				},
				recipientId: post.authorId,
				senderId: viewer.id,
				title: "Reply to approve",
				type: "social.comment",
			},
		]);
	}
	const [comment] = await serializeHeld([held.toObject() as HeldReply], viewer);
	if (!comment) {
		throw new Error("Held reply serialisation failed");
	}
	return comment;
}

/**
 * Writes a comment and what follows it: the post's count, the daily task,
 * the Discord line, the notifications and the writer's subscription. Also
 * how an approved reply comes in (pending-replies), at the time it was written.
 */
export async function publishComment(
	writer: Viewer & { steamId: string },
	post: VisiblePost,
	content: string,
	at: { createdAt?: Date; replyToId?: ObjectIdT } = {}
): Promise<{ comment: CommentLean; reward: DailyReward | null }> {
	const postId = String(post._id);
	const viewer = writer;
	const { replyToId } = at;
	const authorId = new ObjectId(viewer.id);
	const comment = await withTransaction(async (session) => {
		const [created] = await CommentModel.create(
			[
				{
					authorId,
					authorSteamId: viewer.steamId,
					message: content,
					postId: post._id,
					...(at.createdAt ? { createdAt: at.createdAt } : {}),
					...(replyToId ? { replyToId } : {}),
				},
			],
			{ session }
		);
		if (!created) {
			throw new Error("Comment not created");
		}
		await PostModel.updateOne(
			{ _id: post._id },
			{ $inc: { commentCount: 1 } },
			{ session }
		);
		return created;
	});
	// A guild-only post stays in the guild: no daily task, no Discord line, and
	// only the members it has now hear about the comment.
	const audience = await guildPostAudience(post);
	const reward = post.guildOnly ? null : await claimDaily(viewer.id, "comment");
	if (!post.guildOnly) {
		announceReply({
			authorName: viewer.name,
			commentId: comment._id,
			content,
			postId,
		});
	}
	// Subscribers (excluding the commenter) get "New Comment"; then
	// auto-subscribe. A subscriber the comment mentions gets the mention alone.
	const mentioned = await mentionedUserIds(content);
	const subscribers = await PostSubscriptionModel.find({
		postId: post._id,
		userId: {
			$ne: authorId,
			...(audience ? { $in: audience } : {}),
			...(mentioned.length > 0 ? { $nin: mentioned } : {}),
		},
	})
		.select("userId")
		.limit(MAX_SUBSCRIBER_FANOUT)
		.lean();
	await notify(
		subscribers.map((s) => ({
			message: `${viewer.name} replied: "${snippet(content)}"`,
			payload: { href: `/activity/${postId}`, postId },
			recipientId: s.userId,
			senderId: authorId,
			title: "New Comment",
			type: "social.comment",
		}))
	);
	const subscribing = setPostSubscription(viewer, postId, true);
	// An approved reply's writer may have left a guild-only post's guild.
	await (at.createdAt ? subscribing.catch(() => false) : subscribing);
	await notifyMentions({
		audience,
		authorId,
		authorName: viewer.name,
		commentId: comment._id,
		context: replyToId ? "reply" : "comment",
		postId,
		text: content,
	});
	return { comment: comment.toObject() as CommentLean, reward };
}

/** Visible comment, or null. */
const findComment = async (commentId: string) =>
	validId(commentId)
		? await CommentModel.findOne({
				_id: commentId,
				deleted: DELETED.visible,
			}).lean()
		: null;

/** What a comment's post says about who may read it (empty: the row is gone). */
const scopeOf = async (comment: { postId: ObjectIdT }) =>
	(await PostModel.findById(
		comment.postId,
		"guildId guildOnly",
		WITH_GUILD_ONLY
	).lean()) ?? {};

/** delete_comment.php (author → 1) + staff removal (2, written to the staff log). */
export async function deleteComment(
	viewer: Viewer,
	commentId: string,
	options: DeleteOptions = {}
): Promise<number> {
	const comment = await findComment(commentId);
	if (!comment) {
		throw socialNotFound("Comment not found");
	}
	const asStaff = isStaffRemoval(viewer, options);
	const isOwner = String(comment.authorId) === viewer.id;
	if (!(isOwner || isModerator(viewer))) {
		if ((await guildPostAccess(await scopeOf(comment), viewer)) === "none") {
			throw socialNotFound("Comment not found");
		}
		throw new SocialError(
			403,
			"PERMISSION",
			"You can only delete your own comments"
		);
	}
	const state = isOwner && !asStaff ? DELETED.author : DELETED.admin;
	const removed = await withTransaction(async (session) => {
		const res = await CommentModel.updateOne(
			{ _id: comment._id, deleted: DELETED.visible },
			{ $set: deletedFields(viewer, state, options) },
			{ session }
		);
		if (res.modifiedCount !== 1) {
			return false;
		}
		await PostModel.updateOne(
			{ _id: comment.postId, commentCount: { $gt: 0 } },
			{ $inc: { commentCount: -1 } },
			{ session }
		);
		if (state === DELETED.admin) {
			await logStaffDelete(
				viewer,
				`feed comment ${String(comment._id)} by ${authorLabel(comment.authorSteamId, comment.authorId)} on post ${String(comment.postId)}`,
				options,
				session
			);
		}
		return state === DELETED.admin;
	});
	if (removed) {
		await removalXp(viewer, "comment", comment._id, comment);
	}
	return state;
}

/** like_comment.php as an idempotent set. */
export async function setCommentLike(
	viewer: Viewer & { steamId: string },
	commentId: string,
	liked: boolean
): Promise<{ likeCount: number; liked: boolean }> {
	const comment = await findComment(commentId);
	const scope = comment ? await scopeOf(comment) : {};
	const access = comment ? await guildPostAccess(scope, viewer) : "none";
	if (!comment || access === "none") {
		throw socialNotFound("Comment not found");
	}
	if (access === "read") {
		throw socialForbidden("Only members of the guild can like this comment");
	}
	const userId = new ObjectId(viewer.id);
	const { changed, likeCount } = await retryOnDuplicate(() =>
		withTransaction(async (session) => {
			const existing = await CommentLikeModel.findOne({
				commentId: comment._id,
				userId,
			})
				.session(session)
				.lean();
			if (liked === Boolean(existing)) {
				const current = await CommentModel.findById(comment._id)
					.session(session)
					.select("likeCount")
					.lean();
				return { changed: false, likeCount: current?.likeCount ?? 0 };
			}
			if (liked) {
				await CommentLikeModel.create(
					[{ commentId: comment._id, steamId: viewer.steamId, userId }],
					{ session }
				);
			} else {
				await CommentLikeModel.deleteOne({
					commentId: comment._id,
					userId,
				}).session(session);
			}
			const updated = await CommentModel.findOneAndUpdate(
				{ _id: comment._id },
				{ $inc: { likeCount: liked ? 1 : -1 } },
				{ returnDocument: "after", session }
			)
				.select("likeCount")
				.lean();
			return { changed: true, likeCount: updated?.likeCount ?? 0 };
		})
	);
	if (
		changed &&
		liked &&
		String(comment.authorId) !== viewer.id &&
		inAudience(await guildPostAudience(scope), comment.authorId) &&
		!(await recentlyNotified(
			comment.authorId,
			userId,
			"social.comment_like",
			commentId
		))
	) {
		await notify([
			{
				message: `${viewer.name} liked your comment: "${snippet(contentPlainSource(comment))}"`,
				payload: {
					href: `/activity/${comment.postId}`,
					postId: String(comment.postId),
					targetId: commentId,
				},
				recipientId: comment.authorId,
				senderId: userId,
				title: "New Like",
				type: "social.comment_like",
			},
		]);
	}
	return { likeCount, liked };
}
