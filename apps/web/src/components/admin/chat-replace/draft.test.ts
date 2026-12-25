/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import type { ChatReplaceRule } from "@hype/contracts/chat-replace";

import {
	ruleDraftErrors,
	ruleDraftOf,
	ruleInputOf,
	rulePreview,
} from "./draft";

const RULE: ChatReplaceRule = {
	changedBy: { id: "b".repeat(24), name: "Kiwi" },
	enabled: false,
	id: "a".repeat(24),
	mode: "contains",
	pattern: "ez",
	replacement: "good game",
	updatedAt: "2026-12-25T08:00:00.000Z",
};

describe("chat replacement form", () => {
	test("starts from the rule and sends only what the API takes", () => {
		expect(ruleInputOf(ruleDraftOf(RULE))).toEqual({
			enabled: false,
			mode: "contains",
			pattern: "ez",
			replacement: "good game",
		});
		expect(ruleDraftOf()).toEqual({
			enabled: true,
			mode: "word",
			pattern: "",
			replacement: "",
		});
	});

	test("trims what staff typed and names each mistake", () => {
		const draft = { ...ruleDraftOf(), pattern: " ez ", replacement: " gg " };
		expect(ruleDraftErrors(draft)).toEqual({
			pattern: null,
			replacement: null,
		});
		expect(ruleInputOf(draft)).toMatchObject({
			pattern: "ez",
			replacement: "gg",
		});
		const errors = ruleDraftErrors({ ...ruleDraftOf(), replacement: "{red}" });
		expect(errors.pattern).toBe("Enter the text to swap.");
		expect(errors.replacement).toContain("colour codes");
	});

	test("shows a line as others read it", () => {
		const draft = { ...ruleDraftOf(), pattern: "ez", replacement: "gg" };
		expect(rulePreview(draft, "EZ, ezra")).toBe("gg, ezra");
		expect(rulePreview(ruleDraftOf(), "EZ")).toBeNull();
	});
});
