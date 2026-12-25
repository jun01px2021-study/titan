// The store items of The Hunt (#387): nine cards for every hunt, written when
// the hunt starts. No shop sells them and nothing else drops them.
import {
	HUNT_CARD_TYPE,
	HUNT_CARDS,
	huntCardLegacyId,
} from "@hype/contracts/hunt";
import { HUNT_KEEP_MINUTES } from "@hype/contracts/hunt-limits";
import { StoreItemModel } from "@hype/db";

import { invalidateStoreCatalog } from "../inventory/catalog-cache";
import {
	type CatalogItemDef,
	ensureReleasedItems,
} from "../inventory/released-items";
import type { Id } from "./hunts";

/** The rule of #2027 in one line; `days` is null while no card goes back. */
const ruleText = (days: number | null): string =>
	days === null
		? ""
		: ` While the hunt runs, a card whose holder does not play for ${HUNT_KEEP_MINUTES} minutes in ${days} days goes back into play.`;

const cardText = (hunt: number, name: string, days: number | null): string =>
	`The only ${name} of hunt ${hunt}. Hold all nine first and you win.${ruleText(days)}`;

const huntCardItems = (hunt: number, days: number | null): CatalogItemDef[] =>
	HUNT_CARDS.map(({ card, image, name }) => ({
		description: cardText(hunt, name, days),
		function: "hunt-card",
		image,
		legacyId: huntCardLegacyId(hunt, card),
		name: `${name}, Hunt ${hunt}`,
		price: 0,
		quality: "Legendary",
		type: HUNT_CARD_TYPE,
	}));

/** Adds the nine cards of a hunt when they are missing; all nine, in order. */
export async function ensureHuntCards(
	hunt: number,
	days: number | null
): Promise<{ card: number; itemId: Id }[]> {
	await ensureReleasedItems(huntCardItems(hunt, days));
	const rows = await StoreItemModel.find(
		{
			legacyId: {
				$in: HUNT_CARDS.map(({ card }) => huntCardLegacyId(hunt, card)),
			},
			type: HUNT_CARD_TYPE,
		},
		{ legacyId: 1 }
	).lean<{ _id: Id; legacyId: number }[]>();
	return HUNT_CARDS.map(({ card }) => {
		const row = rows.find(
			({ legacyId }) => legacyId === huntCardLegacyId(hunt, card)
		);
		if (!row) {
			// Another item has the number, or the insert failed.
			throw new Error(`hunt ${hunt}: no store item for card ${card}`);
		}
		return { card, itemId: row._id };
	});
}

/** The rule changed while this hunt runs: its cards say the new one. */
export async function rewriteCardText(
	hunt: number,
	days: number | null
): Promise<void> {
	await StoreItemModel.bulkWrite(
		HUNT_CARDS.map(({ card, name }) => ({
			updateOne: {
				filter: {
					legacyId: huntCardLegacyId(hunt, card),
					type: HUNT_CARD_TYPE,
				},
				update: { $set: { description: cardText(hunt, name, days) } },
			},
		}))
	);
	invalidateStoreCatalog();
}
