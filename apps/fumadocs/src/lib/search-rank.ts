// Re-rank docs search results so the page a query names comes first.
// The full-text index scores a page by its best matching block, so a page
// that mentions "rules" in a long paragraph can outrank "Rules overview".
// The generated reference (API routes, developer pages) is most of the index,
// so guides come before it unless the title names a reference page.
// Unit-tested in search-rank.test.ts.
import type { SortedResult } from "fumadocs-core/search";

const SPACES = /\s+/g;
const WORD_SPLIT = /[^\p{L}\p{N}]+/u;

const REFERENCE = /^\/docs\/(api|developer)(\/|$)/;

const normalize = (value: string) =>
	value.toLowerCase().replace(SPACES, " ").trim();

/** How well a page title matches the query: 3 exact, 2 prefix, 1 word, 0 none. */
export function titleScore(title: string, query: string): number {
	const t = normalize(title);
	const q = normalize(query);
	if (q === "") {
		return 0;
	}
	if (t === q) {
		return 3;
	}
	if (t.startsWith(`${q} `)) {
		return 2;
	}
	const words = t.split(WORD_SPLIT);
	const terms = q.split(WORD_SPLIT).filter(Boolean);
	return terms.length > 0 && terms.every((term) => words.includes(term))
		? 1
		: 0;
}

/** 0: the title is or starts with the query, 1: guides, 2: the reference. */
function tier(group: { reference: boolean; score: number }): number {
	if (group.score >= 2) {
		return 0;
	}
	return group.reference ? 2 : 1;
}

/**
 * Stable re-order of page groups (a `page` result followed by its heading
 * and text hits): pages named by the query, then guides, then the reference;
 * within each by how well the title matches, then in the index's order.
 */
export function rankResults<T extends SortedResult<unknown>>(
	results: T[],
	query: string
): T[] {
	const groups: { hits: T[]; reference: boolean; score: number }[] = [];
	for (const result of results) {
		const current = groups.at(-1);
		if (result.type === "page" || !current) {
			groups.push({
				hits: [result],
				reference: REFERENCE.test(result.url),
				score:
					result.type === "page" && typeof result.content === "string"
						? titleScore(result.content, query)
						: 0,
			});
		} else {
			current.hits.push(result);
		}
	}
	return groups
		.map((group, index) => ({ ...group, index }))
		.sort(
			(a, b) =>
				tier(a) - tier(b) ||
				b.score - a.score ||
				Number(a.reference) - Number(b.reference) ||
				a.index - b.index
		)
		.flatMap((group) => group.hits);
}
