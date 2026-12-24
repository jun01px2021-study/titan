// Which daily contract a player is handed (a drop every 3 hours, or a replace):
// a random one that can be done, the ones staff made to drop often more likely
// (#1699) and the ones with a rarity less (#193). On an MvM server, or alone
// with bots, one that can progress there, as contracts for real players can't
// (titantf/titan#1607).
import {
	DAILY_RARITY_RULES,
	dailyRarity,
} from "@hype/contracts/daily-contract-rules";
import { pickWeighted } from "@hype/db/lib/fair";

import { eventPlace, offeredAt } from "../challenges-contracts/players-only";
import type { EventCtx } from "../core/registry";
import { canBeDone, playerQuest } from "./quest-text";

/** How likely a contract drops next to the others: 1 is a normal one. */
export function offerWeight(quest: {
	dropWeight?: number | null;
	rarity?: string | null;
}): number {
	const rarity = dailyRarity(quest.rarity);
	return (
		(quest.dropWeight ?? 1) *
		(rarity ? DAILY_RARITY_RULES[rarity].dropWeight : 1)
	);
}

/** One of `rows` as players get it, null when none can be done. */
export async function offerQuest<
	T extends {
		description?: string;
		dropWeight?: number | null;
		filter?: unknown;
		rarity?: string | null;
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
	return pickWeighted(offeredAt(offers, await eventPlace(ctx)), ({ quest }) =>
		offerWeight(quest)
	).quest;
}
