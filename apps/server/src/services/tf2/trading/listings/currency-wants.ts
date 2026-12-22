// Wants used to have a kind of their own for a price in keys and metal
// (#1367). Now keys and metal are items with a quantity, so every stored
// price becomes the items it stands for: 2 keys and 12 scrap are 2x Mann Co.
// Supply Crate Key, 1x Refined Metal and 1x Reclaimed Metal.

import type { Want } from "@hype/contracts/tf2-trading/listing";
import {
	type Price,
	SCRAP_PER_RECLAIMED,
	SCRAP_PER_REFINED,
} from "@hype/contracts/tf2-trading/price";
import { type Tf2ListingDoc, Tf2ListingModel } from "@hype/db";

import type { Catalog } from "../catalog/catalog";
import { describeSpec } from "../items/describe";
import { asFilter } from "../posts/post-store";

/** Definition indexes of the currency items in the game's item schema. */
const KEY = 5021;
const REFINED = 5002;
const RECLAIMED = 5001;
const SCRAP = 5000;

/** A want as stored before or after the change. */
type StoredWant = Want | { kind: "currency"; price: Price };

/** The items a price stands for, in as few pieces of metal as it takes. */
export function itemsOfPrice(
	price: Price
): readonly { defindex: number; quantity: number }[] {
	const belowRefined = price.scrap % SCRAP_PER_REFINED;
	return [
		{ defindex: KEY, quantity: price.keys },
		{
			defindex: REFINED,
			quantity: Math.floor(price.scrap / SCRAP_PER_REFINED),
		},
		{
			defindex: RECLAIMED,
			quantity: Math.floor(belowRefined / SCRAP_PER_RECLAIMED),
		},
		{ defindex: SCRAP, quantity: belowRefined % SCRAP_PER_RECLAIMED },
	].filter((item) => item.quantity > 0);
}

/**
 * Turns the prices of every stored listing into items, in place; returns how
 * many listings changed. A listing edited meanwhile waits for the next run.
 * updatedAt stays: the trader changed nothing.
 */
export async function carryOverCurrencyWants(
	loadCatalog: () => Promise<Catalog>
): Promise<number> {
	const old = await Tf2ListingModel.find(
		asFilter<Tf2ListingDoc>({ kind: "listing", "wants.kind": "currency" }),
		{ updatedAt: 1, wants: 1 }
	).lean<Pick<Tf2ListingDoc, "_id" | "updatedAt" | "wants">[]>();
	if (old.length === 0) {
		return 0;
	}
	const catalog = await loadCatalog();
	const results = await Promise.all(
		old.map((listing) => {
			const wants = (listing.wants as StoredWant[]).flatMap<Want>((want) =>
				want.kind === "currency"
					? itemsOfPrice(want.price).map(({ defindex, quantity }) => ({
							item: describeSpec(catalog, { defindex }),
							kind: "item" as const,
							quantity,
						}))
					: want
			);
			return Tf2ListingModel.updateOne(
				asFilter<Tf2ListingDoc>({
					_id: listing._id,
					updatedAt: listing.updatedAt,
				}),
				{ $set: { wants } },
				{ timestamps: false }
			);
		})
	);
	return results.filter((result) => result.modifiedCount > 0).length;
}
