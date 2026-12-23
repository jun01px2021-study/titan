/**
 * The docs' own search as one group of the site search (#819): a result per
 * page, opened at the heading or sentence that matched. Pure, safe for
 * client components.
 */
import { MATCH, matchScore } from "@hype/contracts/search-rank";

import type { DocsSearchHit } from "./shared";

export interface DocsResult {
	/** The heading or sentence that matched, when the title did not. */
	description?: string;
	href: string;
	id: string;
	score: number;
	title: string;
}

/** Docs pages listed for one search. */
export const DOCS_RESULTS_MAX = 5;
/** A page of the site wins from the docs page about it. */
const DOCS_COST = 6;
const HEADING_COST = 16;

const pageOf = (url: string) => url.split("#", 1)[0] ?? url;

/** One result per docs page, best first. */
export function docsResults(
	query: string,
	hits: readonly DocsSearchHit[],
	limit = DOCS_RESULTS_MAX
): DocsResult[] {
	const titles = new Map(
		hits.flatMap((hit) =>
			hit.type === "page" ? [[pageOf(hit.url), hit.content] as const] : []
		)
	);
	const best = new Map<string, DocsResult>();
	for (const hit of hits) {
		const page = pageOf(hit.url);
		const title = titles.get(page);
		if (!title) {
			continue;
		}
		const named = matchScore(query, hit.content);
		const result: DocsResult =
			hit.type === "page"
				? {
						href: page,
						id: page,
						score: named > 0 ? named - DOCS_COST : 0,
						title,
					}
				: {
						description: hit.content,
						href: hit.url,
						id: page,
						score:
							hit.type === "heading" && named > 0
								? Math.max(MATCH.text, named - HEADING_COST)
								: MATCH.text,
						title,
					};
		const held = best.get(page);
		if (!held || result.score > held.score) {
			best.set(page, result);
		}
	}
	return [...best.values()]
		.filter((result) => result.score > 0)
		.sort((a, b) => b.score - a.score)
		.slice(0, limit);
}
