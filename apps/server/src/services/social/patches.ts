// Patch notes (patch.php, rss_patches): a read-only archive (#1421). Titan 3's
// updates are GitHub releases, so nothing here writes a note. Each published
// one has a feed post (kind "patch") that carries its likes and comments.

import {
	PATCH_NOTES_ARCHIVED,
	RELEASES_URL,
} from "@hype/contracts/release-notes";
import { BlogPostModel, PatchModel } from "@hype/db";
import { excerpt } from "../../lib/sanitize";
import { renderContentMarkdown } from "../core/format";
import {
	LIST_SEARCH_MAX_TIME_MS,
	searchWords,
	underSearchCap,
	wordsFilter,
} from "../core/list-search";
import { type AuthorSummary, loadAuthors } from "./authors";
import {
	isPublished,
	likeState,
	NOT_PUBLISHED,
	type PatchCard,
	PUBLISHED,
	recordView,
	toPatchCard,
} from "./content-common";
import { patchLabel, searchCards } from "./content-search";
import { SocialError, socialNotFound } from "./errors";
import type { Viewer } from "./viewer";

/** The answer to creating, editing, publishing or pinning a patch note. */
export const patchNotesArchived = () =>
	new SocialError(
		403,
		PATCH_NOTES_ARCHIVED,
		`Patch notes are a read-only archive. New updates are at ${RELEASES_URL}`
	);

const PATCH_CARD_FIELDS = "number title banner publishedAt pinned visible";

/**
 * Patch index: published (everyone) + drafts (editors). `q` keeps patches
 * with every word in the number, title or notes ("2.1.9" finds 2.1.90 on).
 */
export async function listPatches(isEditor: boolean, q?: string) {
	const words = searchWords(q);
	const fields =
		words.length > 0 ? `${PATCH_CARD_FIELDS} content` : PATCH_CARD_FIELDS;
	const find = (live: boolean) =>
		PatchModel.find({
			...(live ? PUBLISHED : NOT_PUBLISHED),
			...wordsFilter(words, ["number", "title", "content"]),
		})
			.sort("-publishedAt -_id")
			.limit(300)
			.select(fields)
			.maxTimeMS(LIST_SEARCH_MAX_TIME_MS)
			.lean();
	const [published, drafts] = await underSearchCap(words, () =>
		Promise.all([find(true), isEditor ? find(false) : Promise.resolve([])])
	);
	const cards = (rows: typeof published) =>
		searchCards(rows, words, patchLabel, toPatchCard);
	return { drafts: cards(drafts), published: cards(published) };
}

export interface PatchDetail extends PatchCard {
	author: AuthorSummary | null;
	blog: { banner: string; id: string; title: string; visible: boolean } | null;
	content: string;
	description: string;
	feedPostId: string | null;
	html: string;
	likeCount: number;
	liked: boolean;
	next: { number: string; title: string } | null;
	previous: { number: string; title: string } | null;
	viewCount: number;
}

export async function getPatch(
	number: string,
	viewer: (Viewer & { steamId: string }) | null,
	isEditor: boolean
): Promise<PatchDetail> {
	const patch = await PatchModel.findOne({ number }).lean();
	if (!(patch && (isPublished(patch) || isEditor))) {
		throw socialNotFound("Patch not found");
	}
	const [authors, previous, next, blog, likes] = await Promise.all([
		loadAuthors([patch.authorId]),
		PatchModel.findOne({
			...PUBLISHED,
			publishedAt: { ...PUBLISHED.publishedAt, $lt: patch.publishedAt },
		})
			.sort("-publishedAt")
			.select("number title")
			.lean(),
		PatchModel.findOne({
			...PUBLISHED,
			publishedAt: { $gt: patch.publishedAt ?? PUBLISHED.publishedAt.$gt },
		})
			.sort("publishedAt")
			.select("number title")
			.lean(),
		patch.blogId
			? BlogPostModel.findOne({
					_id: patch.blogId,
					...(isEditor ? {} : PUBLISHED),
				})
					.select("title banner visible")
					.lean()
			: Promise.resolve(null),
		likeState(patch.feedPostId, viewer),
	]);
	return {
		...toPatchCard(patch),
		author: patch.authorId
			? (authors.get(String(patch.authorId)) ?? null)
			: null,
		blog: blog
			? {
					banner: blog.banner ?? "",
					id: String(blog._id),
					title: blog.title ?? "",
					visible: Boolean(blog.visible),
				}
			: null,
		content: patch.content ?? "",
		description: excerpt(patch.content ?? "", 500),
		feedPostId: likes.feedPostId,
		html: renderContentMarkdown(patch.content ?? ""),
		likeCount: likes.likeCount,
		liked: likes.liked,
		next: next ? { number: next.number, title: next.title ?? "" } : null,
		previous: previous
			? { number: previous.number, title: previous.title ?? "" }
			: null,
		viewCount: patch.viewCount ?? 0,
	};
}

/** POST /patches/:number/view (see recordBlogView). */
export async function recordPatchView(
	number: string,
	viewer: (Viewer & { steamId: string }) | null
): Promise<number> {
	const patch = await PatchModel.findOne({ number, ...PUBLISHED })
		.select("_id")
		.lean();
	if (!patch) {
		throw socialNotFound("Patch not found");
	}
	await recordView("patch", patch._id, viewer);
	const fresh = await PatchModel.findById(patch._id).select("viewCount").lean();
	return fresh?.viewCount ?? 0;
}
