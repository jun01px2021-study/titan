import { describe, expect, test } from "bun:test";

import {
	answered,
	offersRepost,
	pressed,
	sameShares,
	sharesLabel,
	sharesOf,
} from "./repost-shares";
import type { FeedPost } from "./types";

const post = (part: Partial<FeedPost> = {}) =>
	({ canShare: true, deleted: 0, id: "a", kind: "user", ...part }) as FeedPost;

const NONE = { quoteCount: 0, repostCount: 0, reposted: false };

describe("a press on repost", () => {
	test("counts at once, and undo takes exactly that back", () => {
		const before = { quoteCount: 2, repostCount: 4, reposted: false };
		const after = pressed(before, true);
		expect(after).toEqual({ quoteCount: 2, repostCount: 5, reposted: true });
		expect(pressed(after, false)).toEqual(before);
	});

	test("twice counts once, and never goes below nothing", () => {
		const once = pressed(NONE, true);
		expect(pressed(once, true)).toEqual(once);
		expect(pressed(NONE, false)).toEqual(NONE);
		expect(pressed({ ...NONE, reposted: true }, false)).toEqual(NONE);
	});

	test("the server's count replaces the guess and keeps the quotes", () => {
		const guess = { quoteCount: 2, repostCount: 5, reposted: true };
		expect(answered(guess, { repostCount: 9, reposted: true })).toEqual({
			quoteCount: 2,
			repostCount: 9,
			reposted: true,
		});
	});
});

test("a post from before counts existed has none", () => {
	expect(sharesOf(post())).toEqual(NONE);
	expect(sameShares(sharesOf(post()), NONE)).toBe(true);
	expect(sameShares(NONE, pressed(NONE, true))).toBe(false);
});

test("the button's name says what was counted", () => {
	expect(sharesLabel(NONE)).toBe("Repost");
	expect(sharesLabel({ quoteCount: 1, repostCount: 3, reposted: true })).toBe(
		"Reposted, 3 reposts, 1 quote"
	);
});

describe("which posts get the button", () => {
	test("a player's post, also when its author limits who may press", () => {
		expect(offersRepost(post())).toBe(true);
		expect(offersRepost(post({ canShare: false }))).toBe(true);
	});

	test("not a removed post or one for a few readers", () => {
		const guild = { only: true } as FeedPost["guild"];
		const guestbook = { name: "Ana", steamId: "1" } as FeedPost["guestbook"];
		expect(offersRepost(post({ deleted: 1 }))).toBe(false);
		expect(offersRepost(post({ guild }))).toBe(false);
		expect(offersRepost(post({ guestbook }))).toBe(false);
		expect(offersRepost(post({ kind: "patch" }))).toBe(false);
	});

	test("a post kept to a guild since can still be taken back", () => {
		const guild = { only: true } as FeedPost["guild"];
		expect(offersRepost(post({ guild, reposted: true }))).toBe(true);
	});
});
