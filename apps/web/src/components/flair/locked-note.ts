// What the Loadout's locked tiles say (bun-tested in locked-note.test.ts).
import { plainText } from "@hype/contracts/colour-codes";
import {
	type FlairItem,
	flairPriceCents,
	formatFlairCredits,
} from "@hype/contracts/flair-catalog";
import { isLookalike } from "@hype/contracts/pose-lookalikes";
import {
	priceCents,
	type WardrobeItem,
} from "@hype/contracts/wardrobe-catalog";
import { tf2Wardrobe } from "@hype/contracts/wardrobe-tf2";

import { lookItemId } from "@/components/commerce/shop-filters";
import { siteShopRef } from "@/components/commerce/site-shop";

import { lockedReason } from "./flair-preview";

/**
 * What a press on a locked tile says: how to get the item
 * and, for one sold for credits, its shop item, which opens and is bought in
 * this same window. An earned item has neither: its text says how to earn it.
 */
export interface LockedNote {
	href?: string;
	/** The shop item its button opens, or the TF2 look (useItemView). */
	itemId?: string;
	label?: string;
	text: string;
}

const SEE_AND_BUY = "See and buy";

/** The button of an item sold for credits, or nothing. */
const saleOf = (ref: string): Pick<LockedNote, "itemId" | "label"> => {
	const itemId = lookItemId(ref);
	return itemId === null ? {} : { itemId, label: SEE_AND_BUY };
};

/** The note of a locked Flair tile (lockedReason, and its shop item). */
export const flairLockedNote = (item: FlairItem): LockedNote => ({
	text: lockedReason(item),
	...(flairPriceCents(item) === null
		? {}
		: saleOf(siteShopRef("flair", item.id))),
});

/** The note of a locked Wardrobe tile: its shop item, or for one of TF2's own
 * looks, which the Shop does not list, the look itself. A pose that looks the
 * same as another one is not sold any more (#1968). */
export function wardrobeNote(
	item: Pick<WardrobeItem, "id" | "kind" | "name">
): LockedNote {
	const name = plainText(item.name);
	if (isLookalike(item.id)) {
		return { text: `${name} is not sold any more.` };
	}
	const text = `${name} is sold for ${formatFlairCredits(priceCents(item))}.`;
	return tf2Wardrobe(item.id)
		? { itemId: item.id, label: SEE_AND_BUY, text }
		: { ...saleOf(siteShopRef("wardrobe", item.id)), text };
}
