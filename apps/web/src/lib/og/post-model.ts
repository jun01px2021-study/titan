/**
 * The share cards of an activity post and of one reply (#435): who wrote it,
 * its text without spoilers, its first picture or the items it is about,
 * likes and replies. Null, so the site's own card, for what a signed-out
 * visitor does not read: removed, for guild members only, folded after
 * reports or waiting for approval.
 */
import { plainText } from "@hype/contracts/colour-codes";
import { htmlToPlainText } from "@hype/contracts/html-text";
import { qualityColor } from "@hype/contracts/items";

import { brandCardStill } from "@/components/items/brand-cards/spec";
import type {
	FeedPost,
	PostDetailResponse,
	ReplyThread,
} from "@/components/social/types";

import type { DetailArt, DetailCardModel } from "./detail-card";
import { cardRead } from "./read";
import {
	ALT_TEXT,
	countFact,
	firstPicture,
	OBJECT_ID,
	personOf,
} from "./social-text";
import { clampText } from "./text";
import { CARD_CACHE } from "./theme";

/** A post everybody may read: not removed, not for guild members only. */
const isPublic = (post: FeedPost) => post.deleted === 0 && !post.guild?.only;

/** `Post by Heavy on titan.tf: Hello` */
const altOf = (lead: string, name: string | undefined, text: string) =>
	clampText(
		`${lead}${name ? ` by ${name}` : ""} on titan.tf${text ? `: ${text}` : ""}`,
		ALT_TEXT
	);

/** Its first picture, else the banner or the items of what it is about. */
function artOf({ event, html }: FeedPost): DetailArt {
	const src = firstPicture(html) ?? event?.banner ?? null;
	const items = (event?.items?.list ?? []).map((item) => ({
		color: qualityColor(item.quality),
		src: brandCardStill(item.image, item.name) ?? item.image,
	}));
	const [first] = items;
	if (src || !first) {
		return { kind: "cover", src };
	}
	return items.length === 1
		? { ...first, kind: "item" }
		: { items, kind: "items" };
}

export function postCard({ post }: PostDetailResponse): DetailCardModel | null {
	// The comments of a map or an event (`page`) are read on that page.
	if (!isPublic(post) || post.fold || post.page) {
		return null;
	}
	const { event, html, news } = post;
	const person = news
		? { avatar: news.bot.picture, name: news.bot.name }
		: personOf(post.author);
	const title = plainText(news?.title || event?.title);
	const text = htmlToPlainText(html) || news?.excerpt || event?.subtitle || "";
	const kind = news ? "News" : "Post";
	return {
		alt: altOf(kind, person?.name, title || text),
		art: artOf(post),
		facts: [
			...countFact(post.likeCount, "Like"),
			...countFact(post.commentCount, "Reply", "Replies"),
		],
		kind,
		person,
		text: text || null,
		title: title || null,
	};
}

export function replyCard({
	comment,
	post,
}: Pick<ReplyThread, "comment" | "post">): DetailCardModel | null {
	if (!isPublic(post) || comment.fold || comment.awaitingApproval) {
		return null;
	}
	const person = personOf(comment.author);
	const text = htmlToPlainText(comment.html);
	return {
		alt: altOf("Reply", person?.name, text),
		art: { kind: "cover", src: firstPicture(comment.html) },
		facts: [
			...countFact(comment.likeCount, "Like"),
			...countFact(comment.commentCount, "Reply", "Replies"),
		],
		kind: "Reply",
		person,
		text: text || null,
	};
}

export async function loadPost(
	id: string | undefined
): Promise<DetailCardModel | null> {
	if (!(id && OBJECT_ID.test(id))) {
		return null;
	}
	const data = await cardRead<PostDetailResponse>(
		`/api/social/posts/${id}`,
		CARD_CACHE.post
	);
	return data ? postCard(data) : null;
}

export async function loadPostReply(
	id: string | undefined
): Promise<DetailCardModel | null> {
	if (!(id && OBJECT_ID.test(id))) {
		return null;
	}
	const data = await cardRead<ReplyThread>(
		`/api/social/comments/${id}`,
		CARD_CACHE.post
	);
	return data ? replyCard(data) : null;
}
