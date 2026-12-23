// The bigger MvM Cash Packs (#1437): Large, Huge and Jackpot, next to the MvM
// Cash Pack of released-items.ts (#1074). A pack gives its share of the previous
// wave's cash or its minimum, whichever is higher; the plugin holds the same
// numbers as convars (titan_cashpack_<size>_share and _min). They go on sale
// with the rest of RELEASED_ITEMS once the game contract knows their functions.
import { StoreItemModel } from "@hype/db";

import { invalidateStoreCatalog } from "./catalog-cache";
import type { ReleasedItemDef } from "./released-items";

/** The shop text of a Cash Pack: `share` reads before "the cash ...". */
export const cashPackText = (share: string, minimum: number): string => {
	const least = minimum.toLocaleString("en-US");
	return `MvM only. Gives you MvM credits at once: ${share} the cash the previous wave dropped, at least ${least} credits (wave 1 gives ${least}). Use it on RED during setup or a running wave. One cash pack of any size per wave. If the credits cannot be given, the item is refunded.`;
};

export const CASH_PACK_LARGE: ReleasedItemDef = {
	description: cashPackText("half of", 3000),
	function: "Item_MvMCashPackLarge",
	image: "art/items/mvm-cash-pack-large.webp",
	legacyId: 4021,
	name: "Large MvM Cash Pack",
	price: 6999,
	quality: "Rare",
	type: "Consumable",
};

export const CASH_PACK_HUGE: ReleasedItemDef = {
	description: cashPackText("all of", 10_000),
	function: "Item_MvMCashPackHuge",
	image: "art/items/mvm-cash-pack-huge.webp",
	legacyId: 4022,
	name: "Huge MvM Cash Pack",
	price: 14_999,
	quality: "Epic",
	type: "Consumable",
};

export const CASH_PACK_JACKPOT: ReleasedItemDef = {
	description: cashPackText("twice", 30_000),
	function: "Item_MvMCashPackJackpot",
	image: "art/items/mvm-cash-pack-jackpot.webp",
	legacyId: 4023,
	name: "Jackpot MvM Cash Pack",
	price: 34_999,
	quality: "Legendary",
	type: "Consumable",
};

export const BIG_CASH_PACKS: ReleasedItemDef[] = [
	CASH_PACK_LARGE,
	CASH_PACK_HUGE,
	CASH_PACK_JACKPOT,
];

/** The text the MvM Cash Pack was listed with, when its minimum was 100. */
export const OLD_CASH_PACK_TEXT =
	"MvM only. Gives you MvM credits at once: a quarter of the cash the previous wave dropped, at least 100 credits (wave 1 gives 100). Use it on RED during setup or a running wave, once per wave. If the credits cannot be given, the item is refunded.";

/**
 * The MvM Cash Pack already in the catalog (and its variants, which share the
 * function) says 500 credits instead of 100. Only the exact old text is
 * replaced, so a staff edit stays. Returns how many items changed.
 */
export async function fixCashPackText(): Promise<number> {
	const { modifiedCount } = await StoreItemModel.updateMany(
		{ description: OLD_CASH_PACK_TEXT, function: "Item_MvMCashPack" },
		{ $set: { description: cashPackText("a quarter of", 500) } }
	);
	if (modifiedCount > 0) {
		invalidateStoreCatalog();
	}
	return modifiedCount;
}
