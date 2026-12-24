/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { HELP_ARTICLES } from "./help-articles";
import { LEGACY_REDIRECTS } from "./legacy-redirects";
import {
	HELP_HOME,
	HELP_REDIRECTS,
	HELP_SEARCH_REDIRECT,
	HELP_TOPICS,
} from "./legacy-redirects-help";
import { docsPages, servedRoutes, sourcePattern } from "./testing/app-routes";

const pages = docsPages();
const routes = servedRoutes();
const served = (path: string) =>
	routes.some(({ pattern }) => pattern.test(path));

/** Where an old path goes: the first LEGACY_REDIRECTS source that matches. */
const target = (path: string) =>
	LEGACY_REDIRECTS.find(([source]) => sourcePattern(source).test(path))?.[1];

/** True for a docs page that exists, with its heading when one is named. */
const isDocsPage = (href: string) => {
	const [page = "", anchor] = href.split("#");
	return !!pages.get(page) && (!anchor || !!pages.get(page)?.has(anchor));
};

describe("old Help Center addresses (#841)", () => {
	test("no article was lost: 1 to 32, 36, 37 and 101 to 229", () => {
		const numbers = HELP_ARTICLES.map(({ number }) => number);
		expect(numbers).toHaveLength(162);
		expect(new Set(numbers).size).toBe(162);
		// There was no 136.
		expect(numbers.filter((n) => n > 100)).toHaveLength(128);
		expect(numbers).not.toContain(136);
	});

	test("every article leads to its docs page from all its addresses", () => {
		for (const { href, number, question } of HELP_ARTICLES) {
			expect(question.length, `${number}`).toBeGreaterThan(0);
			expect(isDocsPage(href), `${number}: ${href}`).toBe(true);
			for (const path of [
				`/help/article/${number}`,
				`/help/article/${number}/edit`,
				`/help/article/edit/${number}`,
				`/help/edit/${number}`,
				`/support/article/${number}`,
			]) {
				expect(target(path), path).toBe(href);
			}
		}
	});

	test("every topic leads to its part of the docs", () => {
		for (const [id, page] of Object.entries(HELP_TOPICS)) {
			expect(isDocsPage(page), page).toBe(true);
			expect(target(`/help/topics/${id}`), id).toBe(page);
		}
	});

	test("everything else of the Help Center opens the docs' help part", () => {
		expect(pages.has(HELP_HOME)).toBe(true);
		for (const path of [
			"/help",
			"/help/new",
			"/help/topic",
			"/help/topic/12",
			"/help/topics/all",
			"/help/topics/general",
			"/help/article/9999",
			"/support/article/9999",
		]) {
			expect(target(path), path).toBe(HELP_HOME);
		}
		expect(HELP_REDIRECTS.at(-1)?.[0]).toBe("/help/:path*");
	});

	test("its search is the site search, with the same words", () => {
		expect(
			sourcePattern(HELP_SEARCH_REDIRECT.source).test("/help/topics/all")
		).toBe(true);
		expect(HELP_SEARCH_REDIRECT.has.map(({ key }) => key)).toEqual(["q"]);
		expect(served(HELP_SEARCH_REDIRECT.destination)).toBe(true);
	});

	test("the short links go to the answer itself", () => {
		expect(target("/missing-map")).toBe(
			"/docs/help/troubleshooting#missing-map"
		);
		expect(isDocsPage(target("/missing-map") ?? "")).toBe(true);
		expect(isDocsPage(target("/crash") ?? "")).toBe(true);
	});

	test("the old pages are gone, and nothing takes two hops", () => {
		expect(served("/help")).toBe(false);
		expect(served("/help/article/7")).toBe(false);
		for (const [, href] of HELP_REDIRECTS) {
			expect(target(href.split("#")[0] ?? ""), href).toBeUndefined();
		}
	});
});
