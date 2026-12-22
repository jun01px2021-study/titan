import { describe, expect, test } from "bun:test";

import { diffWords } from "./text-diff";

const steps = (before: string, after: string) =>
	diffWords(before, after).map(({ kind, text }) => [kind, text]);

describe("diffWords", () => {
	test("equal texts have no change", () => {
		expect(steps("one two", "one two")).toEqual([["same", "one two"]]);
		expect(steps("", "")).toEqual([]);
	});

	test("a replaced word sits between the words that stayed", () => {
		expect(steps("the red fox", "the blue fox")).toEqual([
			["same", "the "],
			["removed", "red"],
			["added", "blue"],
			["same", " fox"],
		]);
	});

	test("neighbouring changes read as one", () => {
		expect(steps("see you at nine", "see them by nine")).toEqual([
			["same", "see "],
			["removed", "you at"],
			["added", "them by"],
			["same", " nine"],
		]);
	});

	test("added and removed ends", () => {
		expect(steps("", "hello")).toEqual([["added", "hello"]]);
		expect(steps("hello", "")).toEqual([["removed", "hello"]]);
		expect(
			steps("go", "go now please").filter(([kind]) => kind === "removed")
		).toEqual([]);
	});

	test("very long rewrites stay cheap", () => {
		const words = (tag: string) =>
			Array.from({ length: 5000 }, (_, i) => `${tag}${i}`).join(" ");
		const parts = diffWords(words("a"), words("b"));
		expect(parts.map((p) => p.kind)).toEqual(["removed", "added"]);
	});

	test("every part has its own key", () => {
		const keys = diffWords("a b c d", "a x c y").map((p) => p.at);
		expect(new Set(keys).size).toBe(keys.length);
	});
});
