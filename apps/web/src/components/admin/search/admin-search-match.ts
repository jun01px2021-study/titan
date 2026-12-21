// The console's own pages and settings, matched in the browser while the
// server finds players, items, servers and tickets (admin-search-index.ts
// lists them). React-free, unit-tested in admin-search-match.test.ts.

export interface LocalEntry {
	href: string;
	/** Extra words that find it (not shown). */
	keywords?: string;
	/** Second line: the group and what it is for. */
	sub?: string;
	title: string;
}

const SPACES = /\s+/u;

const words = (text: string): string[] =>
	text.toLowerCase().split(SPACES).filter(Boolean);

/**
 * How well an entry fits the query: every word must appear somewhere; a
 * title that starts with the query ranks first, then a title word that
 * starts with a query word, then any hit. 0 is no match.
 */
export function scoreEntry(entry: LocalEntry, query: string): number {
	const q = words(query);
	if (q.length === 0) {
		return 0;
	}
	const title = entry.title.toLowerCase();
	const all =
		`${title}\n${entry.sub ?? ""}\n${entry.keywords ?? ""}`.toLowerCase();
	if (!q.every((w) => all.includes(w))) {
		return 0;
	}
	if (title.startsWith(q.join(" "))) {
		return 3;
	}
	const titleWords = words(title);
	return q.some((w) => titleWords.some((t) => t.startsWith(w))) ? 2 : 1;
}

/** The best `limit` entries for the query, best first, ties in list order. */
export function matchEntries<T extends LocalEntry>(
	entries: readonly T[],
	query: string,
	limit: number
): T[] {
	return entries
		.map((entry, at) => ({ at, entry, score: scoreEntry(entry, query) }))
		.filter((m) => m.score > 0)
		.sort((a, b) => b.score - a.score || a.at - b.at)
		.slice(0, limit)
		.map((m) => m.entry);
}

/** Recent searches: newest first, no repeats (case-insensitive), at most `max`. */
export function pushRecent(
	list: readonly string[],
	query: string,
	max: number
): string[] {
	const q = query.trim();
	if (!q) {
		return [...list];
	}
	return [
		q,
		...list.filter((item) => item.toLowerCase() !== q.toLowerCase()),
	].slice(0, max);
}
