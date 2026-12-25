// Which items with "gift" in their function are money. Gift cards and passes
// are; the Giftapult (#276) is a consumable that is traded and sold back like
// the Medal Shower. No shop sells it: it gives a random chest (#1770).
import { describe, expect, test } from "bun:test";

import { isSellable } from "../inventory/catalog";
import { GIFT_WRAP } from "../inventory/gift-wrap-item";
import { RED_PACKET_ITEM } from "../inventory/red-packet";
import { GIFTAPULT } from "../inventory/released-items";
import { giftBlockReason, isCurrencyLike } from "../market/tradable";
import {
	giftCardFilter,
	isGiftCard,
	isShopItem,
	NO_DEAL_FUNCTION,
	type StoreItemLean,
	shopCatalogFilter,
} from "./items";
import { isValueItem } from "./supply/offer-items";

const GIFT = /gift(?!apult)/iu;

const lean = (item: object) => item as StoreItemLean;
const GIFT_CARD = {
	function: "Item_Gift25",
	name: "Gift Card",
	price: 2500,
	quality: "Rare",
	type: "Miscellaneous",
};

describe("the Giftapult is not a gift card (#276)", () => {
	test("neither the shop nor the gift shop sells it", () => {
		expect(isShopItem(lean(GIFTAPULT))).toBe(false);
		expect(isGiftCard(lean(GIFTAPULT))).toBe(false);
	});

	test("it is on neither the shop's list nor the gift card list", () => {
		const excluded = shopCatalogFilter.$nor.some(
			({ function: rule }) =>
				rule instanceof RegExp && rule.test(GIFTAPULT.function)
		);
		expect(excluded).toBe(true);
		expect(giftCardFilter.$and.at(0)?.function).toEqual(GIFT);
	});

	test("it can be traded, given and sold back", () => {
		expect(isCurrencyLike(GIFTAPULT)).toBe(false);
		expect(giftBlockReason(GIFTAPULT)).toBeNull();
		expect(isSellable(GIFTAPULT)).toBe(true);
	});

	test("deals, daily drops and offers do not take it for money (#2019)", () => {
		expect(NO_DEAL_FUNCTION.test(GIFTAPULT.function)).toBe(false);
		expect(isValueItem(GIFTAPULT)).toBe(false);
		for (const fn of ["Item_Gift25", "Item_GiftPlus", "Item_EXPPack500"]) {
			expect(NO_DEAL_FUNCTION.test(fn)).toBe(true);
			expect(isValueItem({ function: fn })).toBe(true);
		}
	});

	test("gift cards keep their own rules", () => {
		expect(isShopItem(lean(GIFT_CARD))).toBe(false);
		expect(isGiftCard(lean(GIFT_CARD))).toBe(true);
		expect(isCurrencyLike(GIFT_CARD)).toBe(true);
		expect(isSellable(GIFT_CARD)).toBe(false);
	});
});

test("the red packet and the Gift Wrap have catalogue ids of their own", () => {
	// The same id kept whichever came second out of the catalogue.
	expect(RED_PACKET_ITEM.legacyId).not.toBe(GIFT_WRAP.legacyId);
});
