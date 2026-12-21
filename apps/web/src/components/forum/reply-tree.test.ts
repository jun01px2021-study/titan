import { describe, expect, test } from "bun:test";

import {
	countReplies,
	findBranch,
	type ReplyNode,
	replyTree,
} from "./reply-tree";
import type { CommentItem } from "./types";

const comment = (
	id: string,
	inReplyTo: string | null = null,
	replies: CommentItem[] = []
): CommentItem => ({
	author: {
		avatar: "",
		badges: [],
		id: `u-${id}`,
		name: id,
		posts: 0,
	} as unknown as CommentItem["author"],
	canDelete: false,
	createdAt: "2026-12-21T00:00:00.000Z",
	html: id,
	id,
	inReplyTo,
	legacyId: null,
	liked: false,
	likes: 0,
	parentId: null,
	replies,
});

const shape = (nodes: ReplyNode[]): unknown[] =>
	nodes.map((n) =>
		n.children.length > 0 ? [n.comment.id, shape(n.children)] : n.comment.id
	);

describe("replyTree", () => {
	test("nests replies under the reply they answer, oldest first", () => {
		const tree = replyTree([
			comment("a"),
			comment("b", "a"),
			comment("c"),
			comment("d", "b"),
			comment("e", "a"),
		]);
		expect(shape(tree)).toEqual([["a", [["b", ["d"]], "e"]], "c"]);
		expect(countReplies(tree)).toBe(5);
	});

	test("a reply to a gone reply hangs from the top-level comment", () => {
		expect(shape(replyTree([comment("a"), comment("b", "gone")]))).toEqual([
			"a",
			"b",
		]);
	});

	test("only an earlier reply can be a parent", () => {
		expect(shape(replyTree([comment("a", "b"), comment("b", "a")]))).toEqual([
			["a", ["b"]],
		]);
	});
});

describe("findBranch", () => {
	const items = [
		comment("t1", null, [comment("r1"), comment("r2", "r1")]),
		comment("t2", null, [comment("r3")]),
	];

	test("finds a top-level comment with its tree", () => {
		const branch = findBranch(items, "t1");
		expect(branch?.comment.id).toBe("t1");
		expect(branch ? shape(branch.children) : null).toEqual([["r1", ["r2"]]]);
	});

	test("finds a deep reply with its own replies", () => {
		expect(findBranch(items, "r2")?.comment.id).toBe("r2");
		expect(findBranch(items, "r1")?.children[0]?.comment.id).toBe("r2");
	});

	test("null when it is not loaded", () => {
		expect(findBranch(items, "nope")).toBeNull();
	});
});
