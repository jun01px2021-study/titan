/**
 * The questions of the old Help Center in the docs search (titantf/titan#841):
 * people type a whole question ("how do i sign in"), and the docs page that
 * answers it has a shorter heading. The questions and their docs pages are in
 * ../help-articles.ts.
 */
import { foldName, rankByName } from "@hype/contracts/search-rank";

import { HELP_ARTICLES } from "../help-articles";
import type { DocsSearchHit } from "./shared";

/** Questions shown for one search. */
const QUESTIONS_MAX = 3;

const QUESTIONS = HELP_ARTICLES.map((article) => ({
	...article,
	name: foldName(article.question),
}));

const pageOf = (url: string) => url.split("#", 1)[0] ?? url;

/**
 * The hits of the docs search with the pages that answer a question like the
 * typed one put first: the page, the question, then what else matched on that
 * page. One word finds pages and headings well enough by itself, so questions
 * join from two words on. `titleOf` names a docs page.
 */
export function withHelpQuestions(
	query: string,
	hits: readonly DocsSearchHit[],
	titleOf: (page: string) => string | undefined
): DocsSearchHit[] {
	if (!query.trim().includes(" ")) {
		return [...hits];
	}
	const answers = new Map<string, DocsSearchHit[]>();
	for (const { row } of rankByName(
		QUESTIONS,
		query,
		({ name }) => name,
		QUESTIONS_MAX
	)) {
		const page = pageOf(row.href);
		const title = titleOf(page);
		if (!title) {
			continue;
		}
		const group = answers.get(page) ?? [
			{ content: title, id: `help:${page}`, type: "page", url: page },
		];
		group.push({
			content: row.question,
			id: `help:${row.number}`,
			type: "heading",
			url: row.href,
		});
		answers.set(page, group);
	}
	return [
		...[...answers].flatMap(([page, group]) => [
			...group,
			...hits.filter((hit) => hit.type !== "page" && pageOf(hit.url) === page),
		]),
		...hits.filter((hit) => !answers.has(pageOf(hit.url))),
	];
}
