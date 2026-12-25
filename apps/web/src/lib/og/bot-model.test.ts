/// <reference types="bun" />

import { describe, expect, mock, test } from "bun:test";

import type { BotProfile } from "@/components/social/news/types";

// lib/seo reads the site origin from the env at load; tests have no varlock.
mock.module("@/env", () => ({
	ENV: { NEXT_PUBLIC_APP_URL: "https://titan.tf" },
}));

const { absoluteUrl } = await import("@/lib/seo");
const { BOT_SLUG_RE, botCard, botSeo } = await import("./bot-model");

const PICTURE = "/api/social/news/media/6560f0c2a1b2c3d4e5f60720";

const profile = (over: Partial<BotProfile> = {}): BotProfile => ({
	about: "News from the makers of the game.",
	bot: {
		id: "6560f0c2a1b2c3d4e5f60721",
		name: "Game Blog",
		picture: PICTURE,
		slug: "game-blog",
	},
	canManage: false,
	dailyCap: 6,
	firstPostAt: "2026-10-16T23:26:00.000Z",
	latest: [],
	muted: false,
	postCount: 1241,
	siteUrl: "https://www.example.com/",
	status: "active",
	...over,
});

const empty = profile({
	about: " ",
	dailyCap: 0,
	firstPostAt: null,
	postCount: 0,
	status: "ended",
});

describe("botCard", () => {
	test("shows the bot, what it does and its numbers", () => {
		expect(botCard(profile())).toEqual({
			alt: "Game Blog, a news bot on titan.tf",
			art: {
				caption: "example.com",
				kind: "avatar",
				src: absoluteUrl(PICTURE),
			},
			facts: [
				{ label: "Posts", value: "1,241" },
				{ label: "A day at most", value: "6" },
				{ label: "First post", value: "Oct 2026" },
			],
			kind: "News bot",
			text: "News from the makers of the game.",
			title: "Game Blog",
		});
	});

	test("leaves out what a bot has not got", () => {
		const card = botCard(empty);
		expect(card.facts).toEqual([]);
		expect(card.text).toBe("Headlines from example.com.");
		expect(botCard({ ...empty, siteUrl: "" }).text).toBeNull();
	});

	test("draws no picture from another site", () => {
		const { bot } = profile();
		const picture = "https://example.com/logo.png";
		const card = botCard(profile({ bot: { ...bot, picture } }));
		expect(card.art).toMatchObject({ kind: "avatar", src: null });
	});
});

describe("botSeo", () => {
	test("says what the bot is, how much it posts and about what", () => {
		expect(botSeo(profile())).toEqual({
			description:
				"Game Blog, a news bot on titan.tf: 1,241 posts since Oct 2026. News from the makers of the game.",
			title: "Game Blog (news bot)",
		});
		expect(botSeo(empty).description).toBe(
			"Game Blog, a news bot on titan.tf. Headlines from example.com."
		);
	});
});

test("only the server's profile addresses are read", () => {
	expect(BOT_SLUG_RE.test("game-blog")).toBe(true);
	expect(BOT_SLUG_RE.test("../me")).toBe(false);
	expect(BOT_SLUG_RE.test("Game")).toBe(false);
});
