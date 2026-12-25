// Bulk job "cards" (auto craft): every set is a normal craft, one copy of each
// card for one supply crate, exactly as craft-batch.ts does it.
import { crateSize } from "@hype/contracts/card-crate";
import { withTransaction } from "@hype/db/lib/tx";

import { eachInOrder } from "../core/batch-action";
import { cardSetSize, toItemDefView } from "../inventory/catalog";
import {
	cardSeries,
	consumeSet,
	seriesCards,
	shareSet,
} from "../inventory/chests";
import { cardCounts, setsPossible } from "../inventory/craft-batch";
import { InventoryError } from "../inventory/errors";
import type { Owner } from "../inventory/items";
import { pruneLoadout } from "../inventory/loadout";
import { craftedBefore } from "../inventory/repeat-sets";
import { openSupplyCrate } from "../inventory/supply-crate";
import type { BulkHandler } from "./types";

/** Sets that share one transaction. */
const SETS_PER_GROUP = 5;
/** Rewards that share one: sets with a big crate make a smaller group. */
const REWARDS_PER_GROUP = 50;

/** Sets of `series` that share one transaction. */
const groupOf = (series: number): number =>
	Math.max(
		1,
		Math.floor(REWARDS_PER_GROUP / crateSize(cardSetSize(cardSeries(series))))
	);

/** How many whole sets the player's cards of `series` make now. */
export async function setsLeft(owner: Owner, series: number): Promise<number> {
	const def = cardSeries(series);
	return await withTransaction(async (session) => {
		const cards = await seriesCards(def, session);
		return setsPossible(cards, await cardCounts(owner, cards, session));
	});
}

export const cardsHandler: BulkHandler = {
	groupSize: SETS_PER_GROUP,
	paid: false,
	picker: (owner) => async (job, want) => {
		const series = job.pick?.series ?? 0;
		const left = await setsLeft(owner, series);
		const take = Math.min(want, groupOf(series), left);
		return Array.from({ length: take }, (_, i) => String(i));
	},
	refused: (error): error is InventoryError => error instanceof InventoryError,
	async work(job, owner, sets, session) {
		const series = cardSeries(job.pick?.series ?? 0);
		const cards = await seriesCards(series, session);
		const before = await craftedBefore(owner, series.id, session);
		const crates = await eachInOrder(sets, async (_, at) => {
			const heldUntil = await consumeSet(owner, cards, session);
			return await openSupplyCrate(owner, cards.length, session, {
				heldUntil,
				noResale: before + at > 0,
			});
		});
		await pruneLoadout(owner.userId, {
			itemIds: cards.map((card) => card._id),
			session,
		});
		await shareSet(owner, series, cards, session);
		const rewards = crates.flat();
		// One copy of every card per set, of all sets so far.
		const used = job.done + sets.length;
		return {
			detail: {
				kind: "cards",
				used: cards.map((card) => ({
					item: toItemDefView(card),
					quantity: used,
				})),
			},
			gains: rewards.map(({ item, quantity }) => ({ count: quantity, item })),
		};
	},
};
