// Which daily contract a player is handed (a drop every 3 hours, or a replace):
// a random one that can be done, the ones staff made to drop often more likely
// (#1699). On an MvM server, or alone with bots, one that
// can progress there, as contracts for real players can't (titantf/titan#1607).
import { pickWeighted } from "@hype/db/lib/fair";

import { eventPlace, offeredAt } from "../challenges-contracts/players-only";
import type { EventCtx } from "../core/registry";
import { canBeDone, playerQuest } from "./quest-text";

/** One of `rows` as players get it, null when none can be done. */
export async function offerQuest<
	T extends {
		description?: string;
		dropWeight?: number | null;
		filter?: unknown;
	},
>(
	ctx: EventCtx,
	rows: readonly T[],
	codeOf: (row: T) => string
): Promise<T | null> {
	const offers = rows
		.map((row) => ({ code: codeOf(row), row }))
		.filter(({ code, row }) => canBeDone(code, row.filter))
		.map(({ code, row }) => {
			const quest = playerQuest(code, row);
			return { code, filter: quest.filter, quest };
		});
	if (offers.length === 0) {
		return null;
	}
	return pickWeighted(
		offeredAt(offers, await eventPlace(ctx)),
		({ quest }) => quest.dropWeight ?? 1
	).quest;
}
