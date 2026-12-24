// The Pet Egg and the foods before their release (#1608): they are in the
// catalogue but retired. Staff can buy them to test the shop, a player can't,
// and a request that is sent twice is charged once.
//
// Run: bun test src/services/commerce/shop-pets.test.ts
import { describe, expect, test } from "bun:test";
import { PET_EGG_ITEM_TYPE, PETS_PUBLIC } from "@hype/contracts/pets";
import { InventoryItemModel } from "@hype/db";

import { buyItem } from "./shop";
import {
	ledgerOf,
	makeItem,
	makeUser,
	profileOf,
	race,
	setupTestDb,
} from "./test-helpers";

setupTestDb("shop-pets");

const key = () => crypto.randomUUID();
const waitingEgg = () =>
	makeItem({ price: 1000, retiredAt: new Date(), type: PET_EGG_ITEM_TYPE });

describe("a pet item that is not on sale yet", () => {
	test.each([undefined, "user"])("is not sold to role %s", async (role) => {
		const userId = await makeUser({ credits: 5000 });
		const egg = await waitingEgg();
		await expect(
			buyItem(userId, egg, key(), undefined, 1, role)
		).rejects.toMatchObject({ code: "NOT_PURCHASABLE" });
		expect((await profileOf(userId))?.credits).toBe(5000);
	});

	// Once pets are public, retired means retired for staff too.
	test.skipIf(PETS_PUBLIC)(
		"is sold to staff, once for each request",
		async () => {
			const userId = await makeUser({ credits: 5000 });
			const egg = await waitingEgg();
			const k = key();
			const buy = () => buyItem(userId, egg, k, undefined, 1, "mod");
			await race(4, buy);
			expect((await buy()).replayed).toBe(true);
			expect((await profileOf(userId))?.credits).toBe(4000);
			expect(await InventoryItemModel.countDocuments({ userId })).toBe(1);
			expect(await ledgerOf(userId, "shop.purchase")).toHaveLength(1);
		}
	);

	test("no other retired item is sold to staff", async () => {
		const userId = await makeUser({ credits: 5000 });
		const hat = await makeItem({ retiredAt: new Date() });
		await expect(
			buyItem(userId, hat, key(), undefined, 1, "root")
		).rejects.toMatchObject({ code: "NOT_PURCHASABLE" });
	});
});
