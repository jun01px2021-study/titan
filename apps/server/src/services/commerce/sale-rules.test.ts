// Titan+ only, dated and limited items (#1811): who is refused, in every way
// the shop sells an item, and the last copy with many buyers at once.
import { describe, expect, test } from "bun:test";

import {
	CartItemModel,
	InventoryItemModel,
	ShopBundleModel,
	StoreItemModel,
} from "@hype/db";
import { isNeverDropped } from "../inventory/variants";
import { buyBundle } from "./bundles";
import { addToCart, checkoutCart } from "./cart";
import { getStoreItem, serializeItem } from "./items";
import { buyGiftCard, buyItem } from "./shop";
import {
	makeItem,
	makeUser,
	type Oid,
	profileOf,
	race,
	setupTestDb,
} from "./test-helpers";

setupTestDb("sale-rules");

const DAY_MS = 86_400_000;
const key = () => crypto.randomUUID();
const copiesOf = (userId: Oid) => InventoryItemModel.countDocuments({ userId });
const creditsOf = async (userId: Oid) => (await profileOf(userId))?.credits;
const limitSoldOf = async (itemId: string) =>
	(await StoreItemModel.findById(itemId).lean())?.limitSold;
const plusUser = (credits: number) =>
	makeUser({ credits }, { plusUntil: new Date(Date.now() + DAY_MS) });

const NEEDS_PLUS = { code: "PLUS_REQUIRED", status: 403 };
const ENDED = { code: "SALE_ENDED", status: 409 };
const NOT_STARTED = { code: "SALE_NOT_STARTED", status: 409 };
const SOLD_OUT = { code: "SOLD_OUT", status: 409 };

/** One item per rule, each refusing a player without Titan+. */
const REFUSALS = [
	{ error: NEEDS_PLUS, rule: { plusOnly: true }, why: "no Titan+" },
	{ error: ENDED, rule: { saleEndsAt: 1000 }, why: "a late buyer" },
	{
		error: NOT_STARTED,
		rule: { saleStartsAt: Date.now() + DAY_MS },
		why: "an early buyer",
	},
	{ error: SOLD_OUT, rule: { limitSold: 2, shopLimit: 2 }, why: "sold out" },
];

describe("a refused buyer pays nothing and gets nothing", () => {
	for (const { error, rule, why } of REFUSALS) {
		test(`buy now: ${why}`, async () => {
			const userId = await makeUser({ credits: 5000 });
			const itemId = await makeItem({ price: 500, ...rule });
			await expect(buyItem(userId, itemId, key())).rejects.toMatchObject(error);
			expect(await creditsOf(userId)).toBe(5000);
			expect(await copiesOf(userId)).toBe(0);
		});

		test(`cart: ${why}`, async () => {
			const userId = await makeUser({ credits: 5000 });
			await addToCart(userId, await makeItem({ price: 500 }));
			const itemId = await makeItem({ price: 500 });
			await addToCart(userId, itemId);
			await StoreItemModel.updateOne({ _id: itemId }, { $set: rule });
			await expect(checkoutCart(userId, key())).rejects.toMatchObject(error);
			expect(await creditsOf(userId)).toBe(5000);
			expect(await copiesOf(userId)).toBe(0);
			expect(await CartItemModel.countDocuments({ userId })).toBe(2);
		});

		test(`gift: ${why}`, async () => {
			const userId = await makeUser({ credits: 5000 });
			const friend = await makeUser();
			const card = await makeItem({
				function: "Item_Gift10",
				price: 1000,
				...rule,
			});
			await expect(
				buyGiftCard(userId, card, String(friend), key())
			).rejects.toMatchObject(error);
			expect(await creditsOf(userId)).toBe(5000);
			expect(await copiesOf(friend)).toBe(0);
		});

		test(`bundle: ${why}`, async () => {
			const userId = await makeUser({ credits: 5000 });
			const slug = `rule-${error.code.toLowerCase().replaceAll("_", "-")}`;
			await ShopBundleModel.create({
				items: [
					{ itemId: await makeItem({ price: 500, ...rule }), quantity: 2 },
				],
				name: "Two hats",
				price: 800,
				slug,
			});
			await expect(buyBundle(userId, slug, key(), 800)).rejects.toMatchObject(
				error
			);
			expect(await creditsOf(userId)).toBe(5000);
			expect(await copiesOf(userId)).toBe(0);
		});
	}
});

describe("a buyer the rules allow", () => {
	test("a Titan+ player buys a Titan+ only item before its end", async () => {
		const userId = await plusUser(1000);
		const itemId = await makeItem({
			plusOnly: true,
			price: 500,
			saleEndsAt: Date.now() + DAY_MS,
		});
		await buyItem(userId, itemId, key());
		expect(await creditsOf(userId)).toBe(500);
		expect(await copiesOf(userId)).toBe(1);
	});

	test("Titan+ that ran out no longer counts", async () => {
		const userId = await makeUser(
			{ credits: 1000 },
			{ plusUntil: new Date(Date.now() - DAY_MS) }
		);
		const itemId = await makeItem({ plusOnly: true });
		await expect(buyItem(userId, itemId, key())).rejects.toMatchObject(
			NEEDS_PLUS
		);
	});
});

describe("a limited number of copies", () => {
	test("two buyers of the last copy: one gets it, the other is refused", async () => {
		const itemId = await makeItem({ limitSold: 4, price: 500, shopLimit: 5 });
		const buyers = [
			await makeUser({ credits: 500 }),
			await makeUser({ credits: 500 }),
		];
		const { failed, ok } = await race(2, (i) =>
			buyItem(buyers[i] as Oid, itemId, key())
		);
		expect(ok).toHaveLength(1);
		expect(failed).toHaveLength(1);
		expect(failed[0]).toMatchObject(SOLD_OUT);
		expect(await limitSoldOf(itemId)).toBe(5);
		expect(await InventoryItemModel.countDocuments({ itemId })).toBe(1);
		const credits = await Promise.all(buyers.map(creditsOf));
		expect(credits.sort()).toEqual([0, 500]);
	});

	test("many buyers of a few copies never get more than the limit", async () => {
		const itemId = await makeItem({ price: 100, shopLimit: 3 });
		const buyers = await Promise.all(
			Array.from({ length: 12 }, () => makeUser({ credits: 100 }))
		);
		const { failed, ok } = await race(12, (i) =>
			buyItem(buyers[i] as Oid, itemId, key())
		);
		expect(ok).toHaveLength(3);
		expect(failed).toHaveLength(9);
		for (const error of failed) {
			expect(error).toMatchObject(SOLD_OUT);
		}
		expect(await limitSoldOf(itemId)).toBe(3);
		expect(await InventoryItemModel.countDocuments({ itemId })).toBe(3);
	});

	test("more copies than are left: none is sold, fewer still can be", async () => {
		const userId = await makeUser({ credits: 5000 });
		const itemId = await makeItem({ limitSold: 3, price: 500, shopLimit: 5 });
		await expect(
			buyItem(userId, itemId, key(), undefined, 3)
		).rejects.toMatchObject(SOLD_OUT);
		expect(await limitSoldOf(itemId)).toBe(3);
		await buyItem(userId, itemId, key(), undefined, 2);
		expect(await limitSoldOf(itemId)).toBe(5);
		expect(await copiesOf(userId)).toBe(2);
	});

	test("a repeat of the request that got the last copy is answered again", async () => {
		const userId = await makeUser({ credits: 1000 });
		const itemId = await makeItem({ price: 500, shopLimit: 1 });
		const requestId = key();
		const first = await buyItem(userId, itemId, requestId);
		const again = await buyItem(userId, itemId, requestId);
		expect(again.replayed).toBe(true);
		expect(again.purchaseId).toBe(first.purchaseId);
		expect(await limitSoldOf(itemId)).toBe(1);
		expect(await creditsOf(userId)).toBe(500);
	});

	test("a buyer who cannot pay takes no copy", async () => {
		const userId = await makeUser({ credits: 499 });
		const itemId = await makeItem({ price: 500, shopLimit: 1 });
		await expect(buyItem(userId, itemId, key())).rejects.toMatchObject({
			code: "INSUFFICIENT_FUNDS",
		});
		expect(await limitSoldOf(itemId)).toBe(0);
	});
});

describe("what the shop says", () => {
	test("an item without a rule carries none", async () => {
		const item = await getStoreItem(await makeItem());
		expect(serializeItem(item)).not.toHaveProperty("saleRules");
		expect(isNeverDropped(item)).toBe(false);
	});

	test("a ruled item says its rules and leaves the random drops", async () => {
		const saleEndsAt = Date.now() + DAY_MS;
		const item = await getStoreItem(
			await makeItem({ limitSold: 3, plusOnly: true, saleEndsAt, shopLimit: 5 })
		);
		expect(serializeItem(item).saleRules).toEqual({
			endsAt: new Date(saleEndsAt).toISOString(),
			left: 2,
			limit: 5,
			plusOnly: true,
			startsAt: null,
		});
		expect(isNeverDropped({ plusOnly: true })).toBe(true);
		expect(isNeverDropped({ saleEndsAt })).toBe(true);
		expect(isNeverDropped({ saleStartsAt: Date.now() + DAY_MS })).toBe(true);
		expect(isNeverDropped({ shopLimit: 5 })).toBe(true);
	});
});
