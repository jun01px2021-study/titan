import { DOCS_SEARCH_ROUTE, type DocsSearchHit } from "./shared";

/** The key of a docs search in the query cache: both searches share answers. */
export const docsSearchKey = (term: string) => ["docs-search", term] as const;

/** Asks the docs search, for the docs menu and the site search (#819). */
export async function searchDocs(
	term: string,
	signal: AbortSignal
): Promise<DocsSearchHit[]> {
	const response = await fetch(
		`${DOCS_SEARCH_ROUTE}?query=${encodeURIComponent(term)}`,
		{ signal }
	);
	if (!response.ok) {
		throw new Error(`Docs search answered ${response.status}`);
	}
	return response.json();
}
