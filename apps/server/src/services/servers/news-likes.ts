// Likes of the updates in game (`!news`, titantf/titan#341). An update with an
// activity post, its own or that of the titan.tf page it links to, carries that
// post's website likes: the menu shows its like count, and a like from the game
// is the same `PostLike` (same counter, notification and daily task) as the
// like button on the site. The others have nothing to like.
import {
	BlogPostModel,
	DELETED,
	mongoose,
	PostLikeModel,
	PostModel,
	ProfileModel,
	UpdateEntryModel,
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
import { activeUpdates, newsLink } from "../updates/in-game";
import { inGameNow } from "../updates/places";
import { LEGACY_ID_RE, type NewsPostRef, newsPostRef } from "./news-link";

const { ObjectId } = mongoose.Types;

const objectIds = (ids: string[]) => ids.map((id) => new ObjectId(id));

/**
 * The post that carries the likes of each update: that of the page it links
 * to, else its own (null: nothing to like).
 */
async function feedPostIdsOf(
	items: { feedPostId?: unknown; link: string }[]
): Promise<(string | null)[]> {
	const refs = items.map(({ link }) => newsPostRef(link, SITE_ORIGIN));
	const blogIds = refs.flatMap((r) =>
		r?.kind === "blog" && isObjectIdString(r.id) ? [r.id] : []
	);
	const legacyIds = refs.flatMap((r) =>
		r?.kind === "blog" && LEGACY_ID_RE.test(r.id) ? [Number(r.id)] : []
	);
	const numbers = refs.flatMap((r) => (r?.kind === "patch" ? [r.number] : []));
	const slugs = refs.flatMap((r) => (r?.kind === "update" ? [r.slug] : []));
	const [blogs, updates] = await Promise.all([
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
		numbers.length + slugs.length > 0
			? UpdateEntryModel.find({
					$or: [{ patchNumber: { $in: numbers } }, { slug: { $in: slugs } }],
					hidden: { $ne: true },
				})
					.select("feedPostId patchNumber slug")
					.lean<
						{ feedPostId?: unknown; patchNumber?: string; slug: string }[]
					>()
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
	const updatePost = new Map<string, string>();
	for (const update of updates) {
		if (update.feedPostId) {
			updatePost.set(update.slug, String(update.feedPostId));
			if (update.patchNumber) {
				updatePost.set(
					`patch ${update.patchNumber}`,
					String(update.feedPostId)
				);
			}
		}
	}
	const postOf = (ref: NewsPostRef): string | null => {
		switch (ref.kind) {
			case "blog":
				return blogPost.get(ref.id) ?? null;
			case "patch":
				return updatePost.get(`patch ${ref.number}`) ?? null;
			case "update":
				return updatePost.get(ref.slug) ?? null;
			default:
				return ref.id;
		}
	};
	const candidates = items.map(({ feedPostId }, i) => {
		const ref = refs[i];
		return (
			(ref ? postOf(ref) : null) ?? (feedPostId ? String(feedPostId) : null)
		);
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

/** The updates that show in game with the website likes, as `steamId` sees them. */
export async function playerNews(
	steamId: string,
	now = new Date()
): Promise<PlayerNewsItem[]> {
	const [updates, profile] = await Promise.all([
		activeUpdates(now),
		ProfileModel.findOne({ steamId }).select("userId").lean(),
	]);
	const postIds = await feedPostIdsOf(
		updates.map(({ feedPostId, news }) => ({ feedPostId, link: news.link }))
	);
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
	return updates.map(({ news }, i) => {
		const postId = postIds[i] ?? null;
		return {
			body: news.body,
			id: String(news._id),
			likeable: postId !== null,
			likeCount: postId ? Math.max(0, counts.get(postId) ?? 0) : 0,
			liked: postId ? liked.has(postId) : false,
			link: news.link,
			startsAt: news.startsAt.toISOString(),
			title: news.title,
		};
	});
}

/**
 * Like (`liked`) or unlike an active in-game news item for `steamId`: sets the
 * like of its website post (idempotent). 404 NOT_FOUND when the update is not
 * showing, PLAYER_NOT_FOUND without an account, 409 NOT_LIKEABLE
 * when no post on the site carries its likes.
 */
export async function setNewsLike(
	steamId: string,
	newsId: string,
	liked: boolean,
	now = new Date()
): Promise<PlayerNewsLikeResponse> {
	const news = ObjectId.isValid(newsId)
		? await UpdateEntryModel.findOne({
				...inGameNow(now),
				_id: new ObjectId(newsId),
			})
				.select("feedPostId link slug source.kind")
				.lean()
		: null;
	if (!news) {
		throw new SocialError(404, "NOT_FOUND", "That update is not showing.");
	}
	const [postId] = await feedPostIdsOf([
		{ feedPostId: news.feedPostId, link: newsLink(news) },
	]);
	if (!postId) {
		throw new SocialError(
			409,
			"NOT_LIKEABLE",
			"This update has no website post to like."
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
