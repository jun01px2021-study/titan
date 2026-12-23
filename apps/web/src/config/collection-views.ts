/** The two looks at a collection: the slotted book, and what is owned now. */
export type CollectionView = "book" | "checklist";

/**
 * Where one view of a collection lives (#1637): the book at the collection
 * itself, the checklist on a page below it. `owner` is a player's id; without
 * one it is the viewer's own.
 */
export function collectionHref(view: CollectionView, owner?: string): string {
	const base = owner
		? `/collection/${encodeURIComponent(owner)}`
		: "/collection";
	return view === "checklist" ? `${base}/checklist` : base;
}
