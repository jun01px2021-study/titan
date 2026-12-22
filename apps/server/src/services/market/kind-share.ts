// Which copies a long item list holds when it cannot hold them all (#937): a
// player can own more copies than one list should send, and a list cut off at
// a number of rows would hide whole items. Every kind of item keeps a place,
// and only the kinds with the most copies are shortened.

/** The most copies of one kind that fit when `counts` share `limit` places. */
function copiesPerKind(counts: readonly number[], limit: number): number {
	let left = limit;
	let kinds = counts.length;
	for (const count of [...counts].sort((a, b) => a - b)) {
		const share = Math.floor(left / kinds);
		if (count > share) {
			// One copy each even when there are more kinds than places.
			return Math.max(share, 1);
		}
		left -= count;
		kinds -= 1;
	}
	return Number.POSITIVE_INFINITY;
}

/** At most `limit` of `rows`, in their order, with every kind in it. The first copies of a kind stay. */
export function shareByKind<T>(
	rows: readonly T[],
	limit: number,
	kindOf: (row: T) => string
): T[] {
	if (rows.length <= limit) {
		return [...rows];
	}
	const counts = new Map<string, number>();
	for (const row of rows) {
		const kind = kindOf(row);
		counts.set(kind, (counts.get(kind) ?? 0) + 1);
	}
	const most = copiesPerKind([...counts.values()], limit);
	const kept = new Map<string, number>();
	return rows
		.filter((row) => {
			const kind = kindOf(row);
			const n = (kept.get(kind) ?? 0) + 1;
			kept.set(kind, n);
			return n <= most;
		})
		.slice(0, limit);
}
