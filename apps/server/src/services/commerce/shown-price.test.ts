// Every gift shop purchase is refused when it costs more by now than the page
// showed; a lower price is simply charged.
import { describe, expect, test } from "bun:test";

import { InventoryItemModel } from "@hype/db";

import { buyCheatCode, buyExpPack, buyGiftCard, buyPlusGift } from "./shop";
import { makeItem, makeUser, profileOf, setupTestDb } from "./test-helpers";

setupTestDb("shown-price");

const key = () => crypto.randomUUID();

describe("the price the buyer saw (#2218)", () => {
	const offers = [
		{
			buy: (userId: string, itemId: string, shown: number) =>
				buyExpPack(userId, itemId, key(), 2, shown),
			copies: 2,
			currency: "gems",
			fn: "Item_ExpPack1",
		},
		{
			buy: (userId: string, itemId: string, shown: number) =>
				buyCheatCode(userId, itemId, key(), 2, shown),
			copies: 2,
			currency: "gems",
			fn: "Item_CheatCode_Test",
		},
		{
			buy: (userId: string, itemId: string, shown: number) =>
				buyPlusGift(userId, itemId, userId, key(), false, shown),
			copies: 1,
			currency: "gems",
			fn: "Item_Plus1",
		},
		{
			buy: (userId: string, itemId: string, shown: number) =>
				buyGiftCard(userId, itemId, userId, key(), false, shown),
			copies: 1,
			currency: "credits",
			fn: "Item_Gift10",
		},
	] as const;
	for (const { buy, copies, currency, fn } of offers) {
		test(`${fn}: a higher price charges nothing, a lower one is charged`, async () => {
			const buyer = await makeUser({ credits: 5000, gems: 5000 });
			const userId = String(buyer);
			const itemId = await makeItem({
				function: fn,
				price: 300,
				type: "Miscellaneous",
			});
			await expect(buy(userId, itemId, 299)).rejects.toMatchObject({
				code: "PRICE_CHANGED",
				details: { currency, price: 300 },
				status: 409,
			});
			expect((await profileOf(buyer))?.[currency]).toBe(5000);
			expect(await InventoryItemModel.countDocuments({ userId })).toBe(0);

			await buy(userId, itemId, 400);
			expect((await profileOf(buyer))?.[currency]).toBe(5000 - 300 * copies);
		});
	}
});
