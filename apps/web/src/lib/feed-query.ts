// The query of the feed's pages (#1707): a link carries its filter there, and
// a page that sends you on to another one hands it over.

/** `searchParams` of a page. */
export type PageQuery = Record<string, string | string[] | undefined>;

/** The first value of each name. */
export function queryParams(query: PageQuery): URLSearchParams {
	const params = new URLSearchParams();
	for (const [name, value] of Object.entries(query)) {
		const first = Array.isArray(value) ? value[0] : value;
		if (first !== undefined) {
			params.set(name, first);
		}
	}
	return params;
}

/** `path` with the query a page was opened with. */
export function withQuery(path: string, query: PageQuery): string {
	const text = queryParams(query).toString();
	return text ? `${path}?${text}` : path;
}
