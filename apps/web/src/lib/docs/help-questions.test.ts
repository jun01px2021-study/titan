/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { HELP_ARTICLES } from "../help-articles";
import { docsResults } from "./found";
import { withHelpQuestions } from "./help-questions";
import type { DocsSearchHit } from "./shared";

const titleOf = (page: string) => `Title of ${page}`;

const HITS: DocsSearchHit[] = [
	{ content: "Gems", id: "1", type: "page", url: "/docs/economy/gems" },
	{ content: "History", id: "2", type: "text", url: "/docs/economy/gems" },
	{ content: "Maps", id: "3", type: "page", url: "/docs/servers/maps" },
];

describe("old help questions in the docs search (#841)", () => {
	test("every old question finds its docs page", () => {
		for (const { href, question } of HELP_ARTICLES) {
			const hits = withHelpQuestions(question, [], titleOf);
			expect(
				hits.map(({ url }) => url),
				question
			).toContain(href);
		}
	});

	test("the site search shows that page, opened at the answer", () => {
		const query = "why was my bank order marked as failed";
		const [first] = docsResults(query, withHelpQuestions(query, [], titleOf));
		expect(first?.href).toBe("/docs/economy/gems#when-an-order-failed");
		expect(first?.title).toBe("Title of /docs/economy/gems");
	});

	test("a page is listed once, with everything that matched on it", () => {
		const hits = withHelpQuestions("bank order failed", HITS, titleOf);
		const pages = hits.filter(({ type }) => type === "page");
		expect(pages.map(({ url }) => url)).toEqual([
			"/docs/economy/gems",
			"/docs/servers/maps",
		]);
		expect(hits.map(({ id }) => id)).toContain("2");
		expect(new Set(hits.map(({ id }) => id)).size).toBe(hits.length);
	});

	test("one word is left to the docs' own index", () => {
		expect(withHelpQuestions("gems", HITS, titleOf)).toEqual(HITS);
	});

	test("a page that is not in the docs is never shown", () => {
		expect(
			withHelpQuestions("bank order failed", HITS, () => undefined)
		).toEqual(HITS);
	});
});
