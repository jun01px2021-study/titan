import { describe, expect, test } from "bun:test";

import { CHAT_MESSAGE_MAX } from "./chat-limits";
import {
	CHAT_REPLACE_LIMITS,
	type ChatReplaceMatcher,
	chatReplaceInputSchema,
	replaceChat,
} from "./chat-replace";

const rule = (
	mode: ChatReplaceMatcher["mode"],
	pattern: string,
	replacement: string
): ChatReplaceMatcher => ({ mode, pattern, replacement });

const shown = (message: string, ...rules: ChatReplaceMatcher[]) =>
	replaceChat(message, rules).message;

describe("replaceChat", () => {
	test("contains swaps every place and ignores capitals", () => {
		expect(shown("Noob noob NOOBS", rule("contains", "noob", "friend"))).toBe(
			"friend friend friendS"
		);
	});

	test("word leaves longer words alone", () => {
		const ass = rule("word", "ass", "***");
		expect(shown("class pass ass", ass)).toBe("class pass ***");
		expect(shown("ASS, ass!", ass)).toBe("***, ***!");
		expect(shown("assassin éass ass_", ass)).toBe("assassin éass ass_");
	});

	test("exact swaps only a whole message", () => {
		const gg = rule("exact", "GG ez", "good game everyone");
		expect(shown("  gg EZ ", gg)).toBe("good game everyone");
		expect(shown("gg ez lol", gg)).toBe("gg ez lol");
	});

	test("rules run in order, and none reads its own words again", () => {
		expect(shown("aa", rule("contains", "a", "aa"))).toBe("aaaa");
		expect(
			shown("cat", rule("word", "cat", "dog"), rule("word", "dog", "bird"))
		).toBe("bird");
	});

	test("signs of a regular expression are plain text", () => {
		expect(shown("a.*b (a+)+$", rule("contains", "(a+)+$", "x"))).toBe(
			"a.*b x"
		);
	});

	test("letters whose lower case is longer still match", () => {
		expect(shown("İstanbul BAD", rule("word", "bad", "good"))).toBe(
			"İstanbul good"
		);
	});

	test("a mention keeps its name and moves with the text", () => {
		const message = "noob @noob is a noob";
		const spans = [{ length: 5, start: 5, steamId: "1" }];
		const out = replaceChat(message, [rule("word", "noob", "friend")], spans);
		expect(out.message).toBe("friend @noob is a friend");
		expect(out.spans).toEqual([{ length: 5, start: 7, steamId: "1" }]);
	});

	test("the letters next to a mention count as its neighbours", () => {
		const out = replaceChat(
			"@bobass ass",
			[rule("word", "ass", "***")],
			[{ length: 4, start: 0 }]
		);
		expect(out.message).toBe("@bobass ***");
	});

	test("a whole-message rule drops the mentions with the message", () => {
		const out = replaceChat(
			"@bob ez",
			[rule("exact", "@bob ez", "gg")],
			[{ length: 4, start: 0 }]
		);
		expect(out).toEqual({ message: "gg", spans: [] });
	});

	test("a line never grows past the longest message", () => {
		const grow = rule("contains", "a", "a".repeat(100));
		const out = replaceChat(
			`${"a".repeat(20)}@bob`,
			[grow, grow],
			[{ length: 4, start: 20 }]
		);
		expect(out.message).toBe("a".repeat(CHAT_MESSAGE_MAX));
		expect(out.spans).toEqual([]);
	});

	test("the cut never leaves half an emoji", () => {
		const out = shown(
			`b${"x".repeat(8)}`,
			rule("contains", "x", `a${"😀".repeat(31)}`)
		);
		expect(out).toHaveLength(CHAT_MESSAGE_MAX - 1);
		expect(out.isWellFormed()).toBe(true);
	});

	test("without a match the line stays the same", () => {
		const spans = [{ length: 4, start: 3 }];
		expect(
			replaceChat("hi @bob", [rule("contains", "zzz", "y")], spans)
		).toEqual({ message: "hi @bob", spans });
	});
});

describe("chatReplaceInputSchema", () => {
	const input = {
		enabled: true,
		mode: "word",
		pattern: " ez ",
		replacement: "gg",
	};
	const mistake = (change: object) =>
		chatReplaceInputSchema.safeParse({ ...input, ...change }).error?.issues[0]
			?.message;

	test("trims the texts", () => {
		expect(chatReplaceInputSchema.parse(input).pattern).toBe("ez");
	});

	test("names each mistake", () => {
		expect(mistake({ pattern: "  " })).toBe("Enter the text to swap.");
		expect(mistake({ replacement: "" })).toContain("***");
		expect(mistake({ replacement: "{red}hi" })).toContain("colour codes");
		expect(mistake({ replacement: "#ff0000 hi" })).toContain("colour codes");
		expect(mistake({ pattern: "a\u0007b" })).toContain("plain text");
		expect(
			mistake({ pattern: "é".repeat(CHAT_REPLACE_LIMITS.pattern) })
		).toContain(`${CHAT_REPLACE_LIMITS.pattern} characters`);
		expect(mistake({ mode: "regex" })).toBeDefined();
	});
});
