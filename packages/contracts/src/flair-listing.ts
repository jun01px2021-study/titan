// Which flair items a player sees in a list: the one rule for every surface
// that lists flair (the server's GET /api/flair/mine catalogue, the Loadout's
// item picker, the Flair settings view, the legends dressing room). Zod free,
// so client bundles import it.
//
// An item the player owns is always listed. Of the rest:
// - a birthday hat of a year still to come stays hidden (flairListed);
// - a season item is listed only while its season runs, when its campaign
//   contract can still be finished (#1628);
// - an event item (`event`, earned in a site event only) is listed only to
//   its owners, so an event that is not on yet shows nothing.
import { flairListed } from "./flair-birthday";
import { seasonOpen } from "./flair-catalog";
import type { FlairItem } from "./flair-item";

/** What a list needs to know about the player and the moment. */
export interface FlairListingContext {
	now: number;
	owned: ReadonlySet<string>;
}

/** The fields of an item the rule reads. */
type Listable = Pick<FlairItem, "birthday" | "event" | "id" | "season">;

/** Whether `item` is listed for the player (see the rule at the top). */
export const flairListedFor = (
	item: Listable,
	{ now, owned }: FlairListingContext
): boolean =>
	owned.has(item.id) ||
	(item.event === undefined &&
		flairListed(item, now) &&
		(item.season === undefined || seasonOpen(item, now)));

/** The listed items of `items`, in their order. */
export const listFlair = <T extends Listable>(
	items: readonly T[],
	context: FlairListingContext
): T[] => items.filter((i) => flairListedFor(i, context));

/** A list with no player behind it: nothing owned. */
export const publicListing = (now: number): FlairListingContext => ({
	now,
	owned: new Set(),
});
