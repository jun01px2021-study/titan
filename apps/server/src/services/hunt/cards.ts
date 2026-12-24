// The store items of The Hunt (#387): nine cards for every hunt, written when
// the hunt starts. No shop sells them and nothing else drops them.
import {
	HUNT_CARD_TYPE,
	HUNT_CARDS,
	huntCardLegacyId,
} from "@hype/contracts/hunt";
import { StoreItemModel } from "@hype/db";

import {
	type CatalogItemDef,
	ensureReleasedItems,
} from "../inventory/released-items";
import type { Id } from "./hunts";

const huntCardItems = (hunt: number): CatalogItemDef[] =>
	HUNT_CARDS.map(({ card, image, name }) => ({
		description: `The only ${name} of hunt ${hunt}, hidden once on one of Titan's game servers. The first player with all nine cards of this hunt wins it. Trade it, sell it or keep looking.`,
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
	hunt: number
): Promise<{ card: number; itemId: Id }[]> {
	await ensureReleasedItems(huntCardItems(hunt));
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
