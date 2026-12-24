// Likes of the in-game news (`!news`, titantf/titan#341). An in-game news
// item whose link is a titan.tf blog post, patch note or activity post carries
// that post's website likes: the menu shows its like count, and a like from
// the game is the same `PostLike` (same counter, notification and daily task)
// as the like button on the site. Items that link elsewhere (or nowhere) have
// nothing to like.
import {
	BlogPostModel,
	DELETED,
	mongoose,
	PatchModel,
	PostLikeModel,
	PostModel,
	ProfileModel,
	ServerNewsModel,
	UserModel,
} from "@hype/db";
import { isObjectIdString } from "@hype/db/lib/text";
import type {
	PlayerNewsItem,
	PlayerNewsLikeResponse,
} from "@hype/game-contract";

import { SITE_ORIGIN } from "../../lib/site";
import { PUBLISHED } from "../social/content-common";
import { SocialError } from "../social/errors";
import { setPostLike } from "../social/post-reactions";
import { activeNews } from "./game";
import { LEGACY_ID_RE, newsPostRef } from "./news-link";

const { ObjectId } = mongoose.Types;

const objectIds = (ids: string[]) => ids.map((id) => new ObjectId(id));

/** Feed post id carrying the likes of each link (null: nothing to like). */
async function feedPostIdsOf(links: string[]): Promise<(string | null)[]> {
	const refs = links.map((link) => newsPostRef(link, SITE_ORIGIN));
	const blogIds = refs.flatMap((r) =>
		r?.kind === "blog" && isObjectIdString(r.id) ? [r.id] : []
	);
	const legacyIds = refs.flatMap((r) =>
		r?.kind === "blog" && LEGACY_ID_RE.test(r.id) ? [Number(r.id)] : []
	);
	const numbers = refs.flatMap((r) => (r?.kind === "patch" ? [r.number] : []));
	const [blogs, patches] = await Promise.all([
		blogIds.length + legacyIds.length > 0
			? BlogPostModel.find({
					...PUBLISHED,
					$or: [
						{ _id: { $in: objectIds(blogIds) } },
						{ legacyId: { $in: legacyIds } },
					],
				})
					.select("feedPostId legacyId")
					.lean<{ _id: unknown; feedPostId?: unknown; legacyId?: number }[]>()
			: Promise.resolve([]),
		numbers.length > 0
			? PatchModel.find({ ...PUBLISHED, number: { $in: numbers } })
					.select("feedPostId number")
					.lean<{ feedPostId?: unknown; number: string }[]>()
			: Promise.resolve([]),
	]);
	const blogPost = new Map<string, string>();
	for (const blog of blogs) {
		if (blog.feedPostId) {
			blogPost.set(String(blog._id), String(blog.feedPostId));
			if (blog.legacyId) {
				blogPost.set(String(blog.legacyId), String(blog.feedPostId));
			}
		}
	}
	const patchPost = new Map<string, string>();
	for (const patch of patches) {
		if (patch.feedPostId) {
			patchPost.set(patch.number, String(patch.feedPostId));
		}
	}
	const candidates = refs.map((ref) => {
		if (!ref) {
			return null;
		}
		if (ref.kind === "blog") {
			return blogPost.get(ref.id) ?? null;
		}
		return ref.kind === "patch" ? (patchPost.get(ref.number) ?? null) : ref.id;
	});
	const wanted = [...new Set(candidates.filter((id) => id !== null))];
	// Removed and guild-only posts (hidden by default) have nothing to like.
	const visible = new Set(
		wanted.length > 0
			? (
					await PostModel.find({
						_id: { $in: objectIds(wanted) },
						deleted: DELETED.visible,
					})
						.select("_id")
						.lean()
				).map((p) => String(p._id))
			: []
	);
	return candidates.map((id) => (id && visible.has(id) ? id : null));
}

const isoOrNull = (date: Date | null | undefined) =>
	date ? date.toISOString() : null;

/** The active in-game news with the website likes, as `steamId` sees them. */
export async function playerNews(
	steamId: string,
	now = new Date()
): Promise<PlayerNewsItem[]> {
	const [news, profile] = await Promise.all([
		activeNews(now),
		ProfileModel.findOne({ steamId }).select("userId").lean(),
	]);
	const postIds = await feedPostIdsOf(news.map((n) => n.link ?? ""));
	const ids = [...new Set(postIds.filter((id) => id !== null))];
	const [posts, likes] = await Promise.all([
		ids.length > 0
			? PostModel.find({ _id: { $in: objectIds(ids) } })
					.select("likeCount")
					.lean()
			: Promise.resolve([]),
		ids.length > 0 && profile?.userId
			? PostLikeModel.find({
					postId: { $in: objectIds(ids) },
					userId: profile.userId,
				})
					.select("postId")
					.lean()
			: Promise.resolve([]),
	]);
	const counts = new Map(posts.map((p) => [String(p._id), p.likeCount ?? 0]));
	const liked = new Set(likes.map((l) => String(l.postId)));
	return news.map((n, i) => {
		const postId = postIds[i] ?? null;
		return {
			body: n.body ?? "",
			id: String(n._id),
			likeable: postId !== null,
			likeCount: postId ? Math.max(0, counts.get(postId) ?? 0) : 0,
			liked: postId ? liked.has(postId) : false,
			link: n.link ?? "",
			startsAt: isoOrNull(n.startsAt),
			title: n.title,
		};
	});
}

/**
 * Like (`liked`) or unlike an active in-game news item for `steamId`: sets the
 * like of the linked website post (idempotent). 404 NOT_FOUND when the news
 * item is not showing, PLAYER_NOT_FOUND without an account, 409 NOT_LIKEABLE
 * when it links to nothing on the site.
 */
export async function setNewsLike(
	steamId: string,
	newsId: string,
	liked: boolean,
	now = new Date()
): Promise<PlayerNewsLikeResponse> {
	const news = ObjectId.isValid(newsId)
		? await ServerNewsModel.findOne({
				_id: new ObjectId(newsId),
				endsAt: { $gt: now },
				startsAt: { $lte: now },
			})
				.select("link")
				.lean()
		: null;
	if (!news) {
		throw new SocialError(404, "NOT_FOUND", "That news item is not showing.");
	}
	const [postId] = await feedPostIdsOf([news.link ?? ""]);
	if (!postId) {
		throw new SocialError(
			409,
			"NOT_LIKEABLE",
			"This news item has no website post to like."
		);
	}
	const profile = await ProfileModel.findOne({ steamId })
		.select("name userId")
		.lean();
	if (!profile?.userId) {
		throw new SocialError(
			404,
			"PLAYER_NOT_FOUND",
			"No player with that Steam ID."
		);
	}
	const user = await UserModel.findById(profile.userId)
		.select("name role")
		.lean();
	const result = await setPostLike(
		{
			id: String(profile.userId),
			name: profile.name || user?.name || steamId,
			role: user?.role,
			steamId,
		},
		postId,
		liked
	);
	return { likeCount: Math.max(0, result.likeCount), liked: result.liked };
}
