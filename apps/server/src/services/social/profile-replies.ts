// A profile's Replies tab (#965): the replies a player wrote under other
// people's feed and guild posts, newest first, each with the post it answers.
// Forum replies stay in the Forum tab; comments on the profile itself are its
// Guestbook (services/social/wall).
import type { CommentFold } from "@hype/contracts/support";
import {
	CommentModel,
	DELETED,
	mongoose,
	PostModel,
	WITH_GUILD_ONLY,
} from "@hype/db";
import { cursorFilter, encodeCursor } from "@hype/db/lib/pagination";
import { hiddenPostKinds } from "../core/flag-hidden";
import { withFolds } from "../support/reported-comments";
import {
	type CommentLean,
	type FeedComment,
	serializeComments,
} from "./comment-serialize";
import { guildsOf } from "./feed-filter";
import { displayablePostFilter } from "./post-visibility";
import {
	type FeedPost,
	POST_FIELDS,
	type PostLean,
	serializePosts,
} from "./posts";
import type { Viewer } from "./viewer";

const { ObjectId } = mongoose.Types;
type ObjectIdT = mongoose.Types.ObjectId;

/** One reply and the post it is under. */
export interface ProfileReply {
	post: FeedPost;
	reply: FeedComment & { fold?: CommentFold };
}

export interface ProfileRepliesPage {
	items: ProfileReply[];
	nextCursor: string | null;
}

/**
 * Comments read per round. Most of a player's comments usually stand under
 * other people's posts, so one round mostly fills a page; replies under
 * their own, removed or unseen posts cost a few more.
 */
const BATCH = 60;
/** Rounds before a page goes out short (its cursor carries on from there). */
const MAX_ROUNDS = 5;

/**
 * The posts among `postIds` whose replies this viewer may see on the
 * profile: visible and displayable, not a hidden kind, not the player's own,
 * and a guild-only post only for its guild's members (as in the feed:
 * services/social/feed-filter).
 */
async function seenPosts(
	postIds: ObjectIdT[],
	authorId: ObjectIdT,
	guilds: ObjectIdT[],
	hidden: readonly string[]
): Promise<Map<string, PostLean>> {
	const docs = await PostModel.find(
		{
			_id: { $in: postIds },
			// Missing on news and system posts, which are someone else's too.
			authorId: { $ne: authorId },
			deleted: DELETED.visible,
			...displayablePostFilter(hidden),
			...(guilds.length > 0
				? { $or: [{ guildOnly: { $ne: true } }, { guildId: { $in: guilds } }] }
				: {}),
		},
		POST_FIELDS,
		// Without guilds the model leaves every guild-only post out by itself.
		guilds.length > 0 ? WITH_GUILD_ONLY : {}
	).lean<PostLean[]>();
	return new Map(docs.map((d) => [String(d._id), d]));
}

/**
 * GET /profiles/:steamId/replies: a page of the player's replies on other
 * people's posts, newest first, with a (createdAt, _id) cursor over their
 * comments. Replies under removed posts, posts of a switched-off feature and
 * guild-only posts of a guild the viewer is not in are left out; replies the
 * viewer reported come folded, as under the post (#201).
 */
export async function listProfileReplies(
	authorId: ObjectIdT | string,
	viewer: Viewer | null,
	cursor: string | undefined,
	limit: number
): Promise<ProfileRepliesPage> {
	const author = new ObjectId(String(authorId));
	const [guilds, hidden] = await Promise.all([
		guildsOf(viewer),
		hiddenPostKinds(),
	]);
	const kept: { comment: CommentLean; post: PostLean }[] = [];
	let from = cursor;
	let more = true;
	for (let round = 0; round < MAX_ROUNDS && more; round += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: each batch starts where the last one ended
		const batch = await CommentModel.find({
			authorId: author,
			deleted: DELETED.visible,
			...cursorFilter(from, "createdAt", -1),
		})
			.sort("-createdAt -_id")
			.limit(BATCH)
			.lean<CommentLean[]>();
		more = batch.length === BATCH;
		const posts = await seenPosts(
			[...new Map(batch.map((c) => [String(c.postId), c.postId])).values()],
			author,
			guilds,
			hidden
		);
		for (const comment of batch) {
			from = encodeCursor(comment.createdAt, comment._id);
			const post = posts.get(String(comment.postId));
			if (post) {
				kept.push({ comment, post });
			}
			if (kept.length > limit) {
				break;
			}
		}
		if (kept.length > limit) {
			break;
		}
	}
	const page = kept.slice(0, limit);
	const last = page.at(-1)?.comment;
	let nextCursor: string | null = null;
	if (kept.length > limit && last) {
		nextCursor = encodeCursor(last.createdAt, last._id);
	} else if (more) {
		// Out of rounds: carry on after the last comment read.
		nextCursor = from ?? null;
	}
	return { items: await serializePage(page, viewer), nextCursor };
}

async function serializePage(
	page: { comment: CommentLean; post: PostLean }[],
	viewer: Viewer | null
): Promise<ProfileReply[]> {
	if (page.length === 0) {
		return [];
	}
	const unique = [
		...new Map(page.map(({ post }) => [String(post._id), post])).values(),
	];
	const [posts, comments] = await Promise.all([
		serializePosts(unique, viewer),
		serializeComments(
			page.map(({ comment }) => comment),
			viewer
		).then((rows) => withFolds("comment", rows, viewer?.id ?? null)),
	]);
	const postById = new Map(posts.map((p) => [p.id, p]));
	return comments.flatMap((reply) => {
		const post = postById.get(reply.postId);
		return post ? [{ post, reply }] : [];
	});
}
