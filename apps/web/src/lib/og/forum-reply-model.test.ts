/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import type { ForumComment, ThreadDetail } from "@hype/contracts/forum";

import { forumReplyCard, loadForumReplyCard } from "./forum-reply-model";

const ID = "a".repeat(24);
const PICTURE = "https://media.titan.tf/a.webp";

const comment = (over: Partial<ForumComment> = {}) =>
	({
		author: { avatar: "", name: "Medic" },
		html: "<p>Use the Kritzkrieg</p>",
		id: ID,
		likes: 3,
		parentId: null,
		replies: [],
		...over,
	}) as unknown as ForumComment;

const thread = (deleted = 0) =>
	({ thread: { deleted, title: "Best Medigun?" } }) as unknown as ThreadDetail;

const card = (over: Partial<ForumComment> = {}, deleted = 0) =>
	forumReplyCard(thread(deleted), { items: [comment(over)] }, ID);

describe("forumReplyCard", () => {
	test("shows the writer, the text and the thread's title", () => {
		expect(card()).toEqual({
			alt: 'Reply by Medic to "Best Medigun?" on the titan.tf forum: Use the Kritzkrieg',
			art: { kind: "cover", src: null },
			facts: [{ label: "Likes", value: "3" }],
			kind: "Forum reply",
			person: { avatar: null, name: "Medic" },
			text: "Use the Kritzkrieg",
			title: "Best Medigun?",
		});
	});

	test("finds a reply under another one and counts what is below", () => {
		const top = "b".repeat(24);
		const found = forumReplyCard(
			thread(),
			{
				items: [
					comment({
						html: "<p>Top</p>",
						id: top,
						replies: [
							comment({ parentId: top }),
							comment({ id: "c".repeat(24), inReplyTo: ID, parentId: top }),
						],
					}),
				],
			},
			ID
		);
		expect(found?.text).toBe("Use the Kritzkrieg");
		expect(found?.facts?.[1]).toEqual({ label: "Reply", value: "1" });
	});

	test("never shows spoiler text or a picture in a spoiler", () => {
		const hidden = `a trap <img src="${PICTURE}">`;
		const found = card({
			html: `<p>It is <span class="fm-spoiler">${hidden}</span></p>`,
		});
		expect(found?.text).toBe("It is (spoiler)");
		expect(found?.art).toEqual({ kind: "cover", src: null });
		expect(found?.alt).not.toContain("trap");
	});

	test("has no card for a removed thread or reply, or a folded one", () => {
		expect(card({}, 1)).toBeNull();
		expect(card({}, 2)).toBeNull();
		expect(card({ fold: "reviewing" })).toBeNull();
		expect(card({ id: "d".repeat(24) })).toBeNull();
	});
});

test("ids the page does not take are not read", async () => {
	expect(await loadForumReplyCard("12", ID)).toBeNull();
	expect(await loadForumReplyCard(ID, undefined)).toBeNull();
});
