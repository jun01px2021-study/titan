// Which squads of the open wave are selected (#1618), the way file lists do
// it: one click with Ctrl adds or takes away one, one with Shift takes all
// from the last one picked to this one.

export interface Selection {
	/** Where a Shift click counts from. */
	anchor: string | null;
	ids: ReadonlySet<string>;
}

export const NO_SELECTION: Selection = { anchor: null, ids: new Set() };

/** All of these. */
export const selectionOf = (ids: readonly string[]): Selection => ({
	anchor: ids[0] ?? null,
	ids: new Set(ids),
});

/** One more, or one less. */
export function toggled({ ids }: Selection, id: string): Selection {
	const next = new Set(ids);
	if (!next.delete(id)) {
		next.add(id);
	}
	return { anchor: id, ids: next };
}

/**
 * From the last one picked to this one, in the list's order; with `more` on
 * top of what is selected. Without a last one, just this one.
 */
export function rangeTo(
	{ anchor, ids }: Selection,
	id: string,
	order: readonly string[],
	more = false
): Selection {
	const to = order.indexOf(id);
	const start = anchor === null ? -1 : order.indexOf(anchor);
	const from = start < 0 ? to : start;
	const range = order.slice(Math.min(from, to), Math.max(from, to) + 1);
	return {
		anchor: start < 0 ? id : anchor,
		ids: new Set(more ? [...ids, ...range] : range),
	};
}
