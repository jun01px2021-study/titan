/**
 * What a search box tells a screen reader about its results (#2172).
 * `count` is null while something still searches.
 */
export function searchStatus(count: number | null, failed = false): string {
	if (count === null) {
		return "Searching…";
	}
	const found = count === 1 ? "1 result" : `${count} results`;
	if (failed) {
		return `The search is not answering right now. Pages and settings only: ${found}.`;
	}
	return count === 0 ? "Nothing matches." : `${found}.`;
}

/**
 * The search's live region. It stays on the page while the search is open and
 * only its text changes: one that comes and goes with its text is not read.
 * Everybody else sees the same in the list itself.
 */
export function SearchStatus({
	failed,
	groups,
	more = 0,
	searching,
	typed,
}: {
	failed?: boolean;
	groups: readonly { items: readonly unknown[] }[];
	/** Rows found outside the groups; null while those are still searched. */
	more?: number | null;
	searching: boolean;
	/** Whether there are words to search for. */
	typed: boolean;
}) {
	const count =
		searching || more === null
			? null
			: groups.reduce((sum, group) => sum + group.items.length, more);
	return (
		<p className="sr-only" role="status">
			{typed ? searchStatus(count, failed) : ""}
		</p>
	);
}
