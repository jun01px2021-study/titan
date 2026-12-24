import { describe, expect, test } from "bun:test";
import type { FeedComment } from "@/components/social/types";
import { arrangeThreads } from "./reply-order";

let minute = 0;
const comment = (
	id: string,
	author: string,
	likeCount = 0,
	replyTo?: string
): FeedComment => {
	minute += 1;
	return {
		author: { id: author, name: author },
		createdAt: new Date(Date.UTC(2026, 11, 18, 0, minute)).toISOString(),
		id,
		likeCount,
		replyTo,
	} as FeedComment;
};

// Oldest first, as the server sends them.
const rows = [
	comment("a", "ann", 1),
	comment("b", "bob", 5),
	comment("c", "cat", 0),
	comment("a1", "dan", 0, "a"),
	comment("a2", "eve", 0, "a"),
	comment("a3", "bob", 0, "a"),
];
const ids = (threads: ReturnType<typeof arrangeThreads>) =>
	threads.map((t) => t.comment.id);
const none = new Set<string>();

describe("reply order", () => {
	test("oldest keeps the order; newest turns it round", () => {
		const base = { filter: "all", following: none } as const;
		expect(ids(arrangeThreads(rows, { ...base, sort: "oldest" }))).toEqual([
			"a",
			"b",
			"c",
		]);
		expect(ids(arrangeThreads(rows, { ...base, sort: "newest" }))).toEqual([
			"c",
			"b",
			"a",
		]);
	});

	test("top: likes, and replies count twice; ties go to the newest", () => {
		const top = arrangeThreads(rows, {
			filter: "all",
			following: none,
			sort: "top",
		});
		// a: 1 like + 3 replies (7), b: 5, c: 0.
		expect(ids(top)).toEqual(["a", "b", "c"]);
		expect(top[0]?.replies.map((r) => r.id)).toEqual(["a1", "a2", "a3"]);
	});

	test("top: your own like does not move a row", () => {
		// b: 6 likes of others (6) stays under a (7); with yours it would tie.
		const liked = rows.map((row) =>
			row.id === "b" ? { ...row, likeCount: 7, liked: true } : row
		);
		const top = arrangeThreads(liked, {
			filter: "all",
			following: none,
			sort: "top",
		});
		expect(ids(top)).toEqual(["a", "b", "c"]);
	});

	test("following: threads with a followed player or your own comment", () => {
		const following = new Set(["bob"]);
		const pick = (viewerId?: string) =>
			ids(
				arrangeThreads(rows, {
					filter: "following",
					following,
					sort: "oldest",
					viewerId,
				})
			);
		// a has bob's reply, b is bob's.
		expect(pick()).toEqual(["a", "b"]);
		expect(pick("cat")).toEqual(["a", "b", "c"]);
	});
});
