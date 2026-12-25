// One line in the server log for each batch of kills that made the count of a
// Strange item go up (#1358, #316): the proof that kills are counted. It names
// the server, the map, the items and their counts, never the player.
import { log } from "evlog";

/** One Strange copy that got kills from a batch. */
export interface StrangeCount {
	/** The item in the catalogue, not the player's copy of it. */
	itemId: string;
	/** Kills of this batch. */
	kills: number;
	/** Its count with them. */
	total: number;
}

/** What is needed of the event's `EventCtx`. */
interface ProofCtx {
	afterCommit: (fn: () => void) => void;
	readonly server: { readonly name: string };
}

/** Written after the commit: a batch that is tried again has one line. */
export function noteStrangeKills(
	ctx: ProofCtx,
	map: string,
	items: readonly StrangeCount[]
): void {
	if (items.length > 0) {
		ctx.afterCommit(() =>
			log.info({
				action: "inventory.strange_kills_counted",
				items,
				map,
				server: ctx.server.name,
			})
		);
	}
}
