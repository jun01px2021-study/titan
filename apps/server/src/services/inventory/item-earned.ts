// What the player did for an item, read from the cause it was created with
// (#1963). One answer for the item history, the drops feed and the new items
// inbox, so they never tell different stories.
import { DROP_HOW_BY_ORIGIN } from "@hype/contracts/item-history";
import {
	type ItemActivity,
	type ItemSource,
	namesServer,
	sourceKindOf,
} from "@hype/contracts/item-source";
import type { ItemHistoryOrigin } from "@hype/db";

/** The part of an `ItemCause` (./item-history) this reads. */
interface EarnedCause {
	activity?: ItemActivity;
	earned?: ItemSource;
	origin: ItemHistoryOrigin;
	server?: { name: string } | null;
}

/**
 * Null for what was bought, given, refunded or imported (nobody earned it),
 * and for a cause that does not say what happened.
 */
export function causeSource(cause: EarnedCause): ItemSource | null {
	if (!DROP_HOW_BY_ORIGIN[cause.origin]) {
		return null;
	}
	const kind = sourceKindOf(cause.activity);
	const source = cause.earned ?? (kind ? { kind } : null);
	if (!source) {
		return null;
	}
	const server = cause.server?.name;
	return server && namesServer(source.kind) ? { ...source, server } : source;
}
