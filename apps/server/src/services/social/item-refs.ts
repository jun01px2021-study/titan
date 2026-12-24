// What a feed post stores of the items it is about (#840). Two shapes:
// - `itemRefs` and `itemTotal`: the copies a casino event moved (./held-items.ts)
// - the `items` of a rare find (./moment-events.ts), which carry their names too
// What a post shows of them is read with the page (./post-items.ts).
import { qualityRankOf } from "@hype/contracts/item-history";

/** Items a post keeps and lists at most; the rest is a count (#1708). */
export const POST_ITEMS_KEPT = 12;

/** One stored item: its definition, and its copy when it has a serial. */
export interface PostItemRef {
	/** How many of it, when several: these have no serial. */
	count?: number;
	/** The name of the copy's Unusual effect (#1621). */
	effect?: string;
	/** Left out for a present: the post must not say what is in it. */
	itemId?: string;
	serial?: number;
	/** The copies are Shiny (#313). */
	shiny?: boolean;
}

/** Stored on the payload next to the kind's own fields. */
export interface PostItemsPayload {
	itemRefs: PostItemRef[];
	itemTotal: number;
}

/** One rare find. Posts from before the tiles have no `itemId`. */
export interface FoundItem extends PostItemRef {
	/** Without colour codes. */
	name: string;
	quality: string;
}

export const countOf = ({ count }: { count?: number }): number =>
	Math.max(1, count ?? 1);

/** The rows of one key, in the order the keys came. */
function tally<T extends PostItemRef>(
	rows: readonly T[],
	keyOf: (row: T) => string
): { count: number; first: T }[] {
	const groups = Map.groupBy(rows, keyOf);
	return [...groups.values()].flatMap((group) => {
		const [first] = group;
		const count = group.reduce((sum, row) => sum + countOf(row), 0);
		return first ? [{ count, first }] : [];
	});
}

/**
 * Copies of one item as one ref with a count. A present has no item to
 * compare, and Unusual or Shiny copies and the items in `apart` differ from copy to
 * copy.
 */
export const groupRefs = (
	refs: readonly PostItemRef[],
	apart: ReadonlySet<string>
): PostItemRef[] =>
	tally(refs, ({ effect, itemId, serial, shiny }) =>
		itemId && !(serial && (effect || shiny || apart.has(itemId)))
			? `${itemId} ${effect ?? ""} ${shiny ? "shiny" : ""}`
			: `serial ${serial}`
	).map(({ count, first }) =>
		count > 1 && first.itemId
			? {
					count,
					...(first.effect && { effect: first.effect }),
					itemId: first.itemId,
					...(first.shiny && { shiny: true }),
				}
			: first
	);

/** Finds of one item as one find with a count, the best quality first. */
export const mergeFinds = (finds: readonly FoundItem[]): FoundItem[] =>
	tally(
		finds,
		({ itemId, name, quality, shiny }) =>
			`${itemId ?? `${name}\n${quality}`}${shiny ? " shiny" : ""}`
	)
		.map(({ count, first: { itemId, name, quality, ...rest } }) => ({
			...(count > 1 ? { count, ...(rest.shiny && { shiny: true }) } : rest),
			...(itemId && { itemId }),
			name,
			quality,
		}))
		.sort((a, b) => qualityRankOf(b.quality) - qualityRankOf(a.quality))
		.slice(0, POST_ITEMS_KEPT);
