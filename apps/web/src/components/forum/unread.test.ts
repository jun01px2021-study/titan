/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import type { CommentsData } from "./comments-query";
import {
	type LoadedReplies,
	loadUntil,
	newRepliesText,
	SEEK_PAGES,
} from "./unread";

const page = (...ids: string[]) =>
	({
		items: ids.map((id) => ({ id, replies: [{ id: `${id}-under` }] })),
		total: 0,
	}) as unknown as CommentsData;

/** A thread with a page per list of ids, the first `shown` of them loaded. */
function thread(pages: CommentsData[], failAt = Number.POSITIVE_INFINITY) {
	let shown = 1;
	const now = (): LoadedReplies => ({
		data: { pages: pages.slice(0, shown) },
		hasNextPage: shown < pages.length,
		isError: shown >= failAt,
	});
	return {
		more: () => {
			shown += 1;
			return Promise.resolve(now());
		},
		now,
		shown: () => shown,
	};
}

describe("new replies on a card", () => {
	test("say how many, up to 99", () => {
		expect(newRepliesText(1)).toBe("1 new reply");
		expect(newRepliesText(12)).toBe("12 new replies");
		expect(newRepliesText(99)).toBe("99 new replies");
		expect(newRepliesText(240)).toBe("99+ new replies");
	});
});

describe("finding the first new reply", () => {
	test("one that is there loads nothing, under a comment too", async () => {
		const t = thread([page("a"), page("b")]);
		expect(await loadUntil("a", t.now(), t.more)).toBe(true);
		expect(await loadUntil("a-under", t.now(), t.more)).toBe(true);
		expect(t.shown()).toBe(1);
	});

	test("loads page by page until it is there, and no further", async () => {
		const t = thread([page("a"), page("b"), page("c"), page("d")]);
		expect(await loadUntil("c", t.now(), t.more)).toBe(true);
		expect(t.shown()).toBe(3);
	});

	test("gives up at the end, after a failed page, and far down", async () => {
		const end = thread([page("a"), page("b")]);
		expect(await loadUntil("gone", end.now(), end.more)).toBe(false);

		const broken = thread([page("a"), page("b"), page("c")], 2);
		expect(await loadUntil("c", broken.now(), broken.more)).toBe(false);
		expect(broken.shown()).toBe(2);

		const long = thread(
			Array.from({ length: SEEK_PAGES + 3 }, (_, i) => page(`r${i}`))
		);
		const last = `r${SEEK_PAGES + 2}`;
		expect(await loadUntil(last, long.now(), long.more)).toBe(false);
		expect(long.shown()).toBe(SEEK_PAGES + 1);
	});
});
