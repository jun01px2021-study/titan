// Passing a post on (#789): who may repost and quote it, how often that
// happened, and what its author hears. Reposting itself is in ./reposts, a
// quote is a new post (./posts) with a `quotedPostId`.
//
// Both follow the post's "Who can reply and quote" (./reply-rules). A post for
// a few readers stays with them: a guild-only post, one in a guestbook and the
// comments of a page can't be passed on. Neither can a patch note, whose
// archive takes no answers. What a reader sees later is checked again when a
// repost (./feed-reposts) or a quoted card (./quoted-posts) is read.
import { DELETED, mongoose, PostModel, WITH_REPOSTS } from "@hype/db";

import { inAudience } from "../guilds/post-access";
import { assertNotBlocked } from "./block-checks";
import { SocialError, socialNotFound } from "./errors";
import { notify } from "./notify";
import type { PostLean } from "./post-fields";
import { isDisplayablePost } from "./post-visibility";
import { replyAllowed } from "./reply-rules";
import { repostIdOf } from "./repost-id";
import type { Viewer } from "./viewer";
import { getVisiblePost } from "./visible-post";

type ObjectIdT = mongoose.Types.ObjectId;

/** May this post leave the place it was written in at all? */
export const isShareable = (
	post: Pick<
		PostLean,
		| "deleted"
		| "guestbookOfId"
		| "guildOnly"
		| "kind"
		| "pageType"
		| "repostOfId"
	>
): boolean =>
	(post.deleted ?? 0) === DELETED.visible &&
	!(post.guildOnly || post.guestbookOfId || post.pageType || post.repostOfId) &&
	post.kind !== "page" &&
	post.kind !== "patch";

/**
 * The post a viewer wants to repost or quote. 404 when they can't open it,
 * 400 NOT_SHAREABLE for a post that stays where it is, 403 BLOCKED across a
 * block, 403 SHARE_LIMITED when its author's setting leaves the viewer out.
 */
export async function shareablePost(postId: string, viewer: Viewer) {
	const post = await getVisiblePost(postId, viewer);
	if (!isDisplayablePost(post)) {
		throw socialNotFound("Post not found");
	}
	if (!isShareable(post)) {
		throw new SocialError(
			400,
			"NOT_SHAREABLE",
			"This post can't be reposted or quoted"
		);
	}
	if (post.authorId && String(post.authorId) !== viewer.id) {
		await assertNotBlocked(viewer.id, post.authorId);
	}
	const allowed = await replyAllowed([post], viewer.id);
	if (!allowed.has(String(post._id))) {
		throw new SocialError(
			403,
			"SHARE_LIMITED",
			"The author limits who can repost and quote this post"
		);
	}
	return post;
}

/**
 * How many visible reposts or quotes each of these posts has. Quotes nobody
 * but a guild can read are not counted. `except`: whose own do not count.
 */
export async function shareCounts(
	field: "quotedPostId" | "repostOfId",
	postIds: ObjectIdT[],
	except?: ObjectIdT
): Promise<Map<string, number>> {
	if (postIds.length === 0) {
		return new Map();
	}
	const rows = await PostModel.aggregate<{ _id: ObjectIdT; n: number }>([
		{
			$match: {
				...(except ? { authorId: { $ne: except } } : {}),
				deleted: DELETED.visible,
				[field]: { $in: postIds },
			},
		},
		{ $group: { _id: `$${field}`, n: { $sum: 1 } } },
	]).option(field === "repostOfId" ? WITH_REPOSTS : {});
	return new Map(rows.map((row) => [String(row._id), row.n]));
}

/** What a page of posts says about reposts and quotes, by post id. */
export interface ShareCounts {
	quotes: Map<string, number>;
	/** Posts the viewer reposted. */
	reposted: Set<string>;
	reposts: Map<string, number>;
}

export async function loadShares(
	posts: readonly PostLean[],
	viewerId: string | null
): Promise<ShareCounts> {
	const ids = posts.map((post) => post._id);
	const [quotes, reposts, mine] = await Promise.all([
		shareCounts("quotedPostId", ids),
		shareCounts("repostOfId", ids),
		viewerId
			? PostModel.find(
					{
						_id: { $in: ids.map((id) => repostIdOf(viewerId, id)) },
						deleted: DELETED.visible,
					},
					"repostOfId",
					WITH_REPOSTS
				).lean<{ repostOfId: ObjectIdT }[]>()
			: [],
	]);
	return {
		quotes,
		reposted: new Set(mine.map((row) => String(row.repostOfId))),
		reposts,
	};
}

const NOTICES = {
	quote: { does: "quoted", title: "New Quote", type: "social.quote" },
	repost: { does: "reposted", title: "New Repost", type: "social.repost" },
} as const;

export const REPOST_NOTICE = NOTICES.repost.type;

/**
 * Tells a post's author that somebody reposted or quoted it: never about
 * their own, never about a quote they can't read (`audience`). Returns who
 * was told, null when nobody was.
 */
export async function notifyShare(
	kind: keyof typeof NOTICES,
	post: Pick<PostLean, "_id" | "authorId">,
	by: Viewer,
	/** The post the notification opens: the quote, or the reposted post. */
	opens: string,
	audience: readonly ObjectIdT[] | null = null
): Promise<ObjectIdT | null> {
	const { authorId } = post;
	if (
		!authorId ||
		String(authorId) === by.id ||
		!inAudience(audience, authorId)
	) {
		return null;
	}
	const { does, title, type } = NOTICES[kind];
	await notify([
		{
			message: `${by.name} ${does} your post.`,
			payload: {
				href: `/activity/${opens}`,
				postId: opens,
				targetId: String(post._id),
			},
			recipientId: authorId,
			senderId: new mongoose.Types.ObjectId(by.id),
			title,
			type,
		},
	]);
	return authorId;
}
