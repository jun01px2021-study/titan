import { withHelpQuestions } from "@/lib/docs/help-questions";
import {
	DOCS_SEARCH_MAX_QUERY,
	type DocsSearchHit,
	normalizeSearchQuery,
	plainSnippet,
	searchLimit,
} from "@/lib/docs/shared";
import { docsSearch, docsSource } from "@/lib/docs/source";

/** The title of the docs page at `/docs/...`. */
const titleOf = (page: string) =>
	docsSource.getPage(page.split("/").slice(2))?.data.title;

/**
 * Full-text search of the docs: `/docs/search?query=jackpot`. A question the
 * old Help Center answered finds its docs page too. The index is built from
 * the pages once per server and only changes with a deploy, so answers may be
 * cached for a short while.
 */
export async function GET(request: Request): Promise<Response> {
	const params = new URL(request.url).searchParams;
	const query = normalizeSearchQuery(
		params.get("query")?.slice(0, DOCS_SEARCH_MAX_QUERY * 2)
	);
	if (!query) {
		return Response.json([] satisfies DocsSearchHit[]);
	}
	const results = await docsSearch.search(query);
	const hits: DocsSearchHit[] = results
		.map((result) => ({
			content: plainSnippet(result.content, query),
			id: result.id,
			type: result.type,
			url: result.url,
		}))
		.filter((hit) => hit.content.length > 0);
	return Response.json(
		withHelpQuestions(query, hits, titleOf).slice(
			0,
			searchLimit(params.get("limit"))
		),
		{ headers: { "Cache-Control": "public, max-age=300" } }
	);
}
