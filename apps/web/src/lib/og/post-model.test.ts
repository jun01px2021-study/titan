/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import type {
	FeedComment,
	FeedPost,
	PostDetailResponse,
} from "@/components/social/types";

import { loadPost, loadPostReply, postCard, replyCard } from "./post-model";

const PICTURE = "https://media.titan.tf/a.webp";
const HIDDEN = "https://media.titan.tf/hidden.webp";

const GUILD_ONLY = { only: true } as FeedPost["guild"];

const fact = (label: string, value: string) => ({ label, value });

const post = (over: Partial<FeedPost> = {}) =>
	({
		author: { avatar: "https://avatars.steamstatic.com/a.jpg", name: "Heavy" },
		commentCount: 1,
		deleted: 0,
		event: null,
		html: `<p>Look at this</p><p><img src="${PICTURE}" alt=""></p>`,
		likeCount: 12,
		news: null,
		...over,
	}) as unknown as FeedPost;

const card = (over: Partial<FeedPost> = {}) =>
	postCard({ insights: null, post: post(over) } as PostDetailResponse);

const comment = (over: Partial<FeedComment> = {}) =>
	({
		author: { avatar: "", name: "Medic" },
		commentCount: 2,
		html: "<p>I agree</p>",
		likeCount: 1,
		...over,
	}) as unknown as FeedComment;

const reply = (
	over: Partial<FeedComment> = {},
	under: Partial<FeedPost> = {}
) => replyCard({ comment: comment(over), post: post(under) });

describe("postCard", () => {
	test("shows the writer, the text, the first picture and the figures", () => {
		expect(card()).toEqual({
			alt: "Post by Heavy on titan.tf: Look at this",
			art: { kind: "cover", src: PICTURE },
			facts: [fact("Likes", "12"), fact("Reply", "1")],
			kind: "Post",
			person: {
				avatar: "https://avatars.steamstatic.com/a.jpg",
				name: "Heavy",
			},
			text: "Look at this",
			title: null,
		});
	});

	test("never shows spoiler text or a picture in a spoiler", () => {
		const text = '<p>The code is <span class="spoiler">1234</span></p>';
		const picture = `<div class="spoiler"><img src="${HIDDEN}" alt=""></div>`;
		const found = card({ html: `${text}${picture}` });
		expect(found?.text).toBe("The code is (spoiler) (spoiler)");
		expect(found?.art).toEqual({ kind: "cover", src: null });
		expect(JSON.stringify(found)).not.toContain("1234");
		expect(JSON.stringify(found)).not.toContain(HIDDEN);
	});

	test("has no card when not everybody may read it", () => {
		expect(card({ deleted: 1 })).toBeNull();
		expect(card({ deleted: 2 })).toBeNull();
		expect(card({ guild: GUILD_ONLY })).toBeNull();
		expect(card({ fold: "reviewing" })).toBeNull();
		expect(card({ page: { href: "/maps/x", title: "x" } })).toBeNull();
	});

	test("a guild post for everybody has one", () => {
		const guild = { only: false } as FeedPost["guild"];
		expect(card({ guild })?.kind).toBe("Post");
	});

	test("a news post is signed by its bot, with the headline", () => {
		const found = card({
			author: null,
			html: "",
			news: {
				bot: { id: "b", name: "TF2 News", picture: null, slug: "tf2" },
				excerpt: "A new update is out.",
				link: "https://example.com",
				picture: null,
				publishedAt: "2026-12-01T00:00:00.000Z",
				title: "Update released",
			},
		});
		expect(found).toMatchObject({
			alt: "News by TF2 News on titan.tf: Update released",
			person: { avatar: null, name: "TF2 News" },
			text: "A new update is out.",
			title: "Update released",
		});
	});

	test("a post about something on the site shows its title and banner", () => {
		const found = card({
			event: {
				banner: PICTURE,
				href: "/x",
				icon: "ticket",
				subtitle: "Ends soon",
				title: "A lottery",
			},
			html: "",
		});
		expect(found).toMatchObject({
			art: { kind: "cover", src: PICTURE },
			text: "Ends soon",
			title: "A lottery",
		});
	});

	test("a post about items shows them on their quality colour", () => {
		const item = {
			image: "/assets/images/items/chest.png",
			name: "Chest",
			quality: "Epic",
		};
		const about = (list: unknown[]) =>
			card({
				event: {
					href: "/x",
					icon: "gift",
					items: { list, more: 0 },
					subtitle: "Epic quality.",
					title: "Heavy found a Chest",
				} as FeedPost["event"],
				html: "",
			})?.art;
		expect(about([item])).toMatchObject({ kind: "item", src: item.image });
		expect(about([item, item])).toMatchObject({
			items: [{ src: item.image }, { src: item.image }],
			kind: "items",
		});
		expect(about([])).toEqual({ kind: "cover", src: null });
	});
});

describe("replyCard", () => {
	test("shows the writer, the text and the figures", () => {
		expect(reply()).toEqual({
			alt: "Reply by Medic on titan.tf: I agree",
			art: { kind: "cover", src: null },
			facts: [fact("Like", "1"), fact("Replies", "2")],
			kind: "Reply",
			person: { avatar: null, name: "Medic" },
			text: "I agree",
		});
	});

	test("masks spoilers", () => {
		const found = reply({
			html: '<p><span class="spoiler">He dies</span></p>',
		});
		expect(found?.text).toBe("(spoiler)");
		expect(found?.alt).not.toContain("He dies");
	});

	test("has no card when the reply or its post is not for everybody", () => {
		expect(reply({ fold: "reviewing" })).toBeNull();
		expect(reply({ awaitingApproval: true })).toBeNull();
		expect(reply({}, { deleted: 2 })).toBeNull();
		expect(reply({}, { guild: GUILD_ONLY })).toBeNull();
	});
});

test("an id the pages do not take is not read", async () => {
	expect(await loadPost("123")).toBeNull();
	expect(await loadPost(undefined)).toBeNull();
	expect(await loadPostReply("../x")).toBeNull();
});
