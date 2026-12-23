/** One old address that chose its page in the query (lib/clean-addresses.ts). */
export interface AddressRule {
	/** The old path, or a pattern for a page with an id in it. */
	from: string | RegExp;
	/** The query keys that chose the page: they leave the address. */
	keys: readonly string[];
	/** The page's own address; null when this query chose none. */
	to: (query: URLSearchParams, pathname: string) => string | null;
}

/**
 * `/events?view=past` is `/events/past`: one key whose values are pages. A
 * value the page never had opens the page itself, as it did before.
 */
export function pageByKey(
	from: string,
	key: string,
	pages: Readonly<Record<string, string>>
): AddressRule {
	return {
		from,
		keys: [key],
		to: (query) => {
			const value = query.get(key);
			if (value === null) {
				return null;
			}
			return Object.hasOwn(pages, value) ? (pages[value] ?? from) : from;
		},
	};
}
