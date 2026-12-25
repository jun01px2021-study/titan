/**
 * The share card of one reply of a forum thread (#435): who wrote it, its
 * text without spoilers and the thread it is in. Null for a removed reply or
 * thread, and for a reply that is folded after reports.
 */
import type { ForumCommentList, ThreadDetail } from "@hype/contracts/forum";
import { htmlToPlainText } from "@hype/contracts/html-text";

import { replyView } from "@/components/forum/reply-view";

import type { DetailCardModel } from "./detail-card";
import { cardRead } from "./read";
import { ALT_TEXT, countFact, firstPicture, personOf } from "./social-text";
import { clampText } from "./text";
import { CARD_CACHE } from "./theme";

/** As the page takes them: lower case only. */
const ID = /^[a-f0-9]{24}$/;
/** Longest thread title the alt text carries. */
const ALT_TITLE = 80;

export function forumReplyCard(
	{ thread }: Pick<ThreadDetail, "thread">,
	comments: Pick<ForumCommentList, "items">,
	id: string
): DetailCardModel | null {
	const view = replyView(comments.items, id);
	// A removed thread still comes with its title.
	if (thread.deleted !== 0 || !view || view.main.fold) {
		return null;
	}
	const { below, main } = view;
	const person = personOf(main.author);
	const text = htmlToPlainText(main.html);
	return {
		alt: clampText(
			`Reply${person ? ` by ${person.name}` : ""} to "${clampText(thread.title, ALT_TITLE)}" on the titan.tf forum${text ? `: ${text}` : ""}`,
			ALT_TEXT
		),
		art: { kind: "cover", src: firstPicture(main.html) },
		facts: [
			...countFact(main.likes, "Like"),
			...countFact(below.length, "Reply", "Replies"),
		],
		kind: "Forum reply",
		person,
		text: text || null,
		title: thread.title,
	};
}

export async function loadForumReplyCard(
	threadId: string | undefined,
	id: string | undefined
): Promise<DetailCardModel | null> {
	if (!(threadId && id && ID.test(threadId) && ID.test(id))) {
		return null;
	}
	const path = `/api/forum/threads/${threadId}`;
	const [detail, comments] = await Promise.all([
		cardRead<ThreadDetail>(path, CARD_CACHE.thread),
		cardRead<ForumCommentList>(
			`${path}/comments?focus=${id}`,
			CARD_CACHE.thread
		),
	]);
	return detail && comments ? forumReplyCard(detail, comments, id) : null;
}
