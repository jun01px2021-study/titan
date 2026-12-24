/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { docsPages } from "@/lib/testing/app-routes";

import { HELP_TOPICS } from "./help-topics";

describe("questions on the support page (#841)", () => {
	test("every topic is a docs page with its questions", () => {
		const pages = docsPages();
		for (const { href, questions, title } of HELP_TOPICS) {
			expect(pages.has(href), title).toBe(true);
			expect(questions, title).toHaveLength(4);
		}
	});

	test("no question is asked twice", () => {
		const numbers = HELP_TOPICS.flatMap(({ questions }) =>
			questions.map(({ number }) => number)
		);
		expect(new Set(numbers).size).toBe(numbers.length);
	});
});
