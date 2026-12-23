// Gift Stuffed Stocking (#1766): copies players already own open like a chest,
// one copy for one item of the two Nice winter pools, at the odds shown. The
// Titanium stocking stays closed and a function staff chose stays.
import { describe, expect, test } from "bun:test";

import { InventoryItemModel, mongoose, StoreItemModel } from "@hype/db";
import { seasonOf } from "../item-catalog/view";
import { primaryAction } from "./catalog";
import { chestContents } from "./chest-contents";
import { openChest, openChests } from "./chests";
import {
	currentOwner,
	makeItem,
	setupInventoryDatabase,
} from "./inventory.fixtures";
import {
	fixUnusableTexts,
	openableStocking,
	STOCKING_FUNCTION,
	STOCKING_LEGACY_ID,
	UNUSABLE_TEXTS,
} from "./stocking";
import { grantItems } from "./testing";

setupInventoryDatabase();

const TITANIUM_LEGACY_ID = 3683;
/** The first and the last item of each Nice pool. */
const NICE = [2376, 2499, 3478, 3598];
/** Items next to the pools, two of them from the Naughty chests. */
const OUTSIDE = [2375, 2500, 3378, 3599];

const makeStocking = (fields: Record<string, unknown> = {}) =>
	makeItem({
		function: "",
		legacyId: STOCKING_LEGACY_ID,
		name: "Gift Stuffed Stocking",
		price: 0,
		...fields,
	});

const functionOf = async (id: unknown) =>
	(await StoreItemModel.findById(id, { function: 1 }).lean())?.function;

const owned = (itemId: unknown) =>
	InventoryItemModel.countDocuments({
		itemId: new mongoose.Types.ObjectId(String(itemId)),
		userId: currentOwner().userId,
	});

async function makePools() {
	const make = (legacyId: number) => makeItem({ legacyId, price: 100 });
	const nice = await Promise.all(NICE.map(make));
	await Promise.all(OUTSIDE.map(make));
	return new Set(nice.map((item) => String(item._id)));
}

describe("Gift Stuffed Stocking (#1766)", () => {
	test("a copy owned before the change opens for one Nice item", async () => {
		const pool = await makePools();
		const stocking = await makeStocking();
		const [first, second] = await grantItems(currentOwner(), stocking._id, 2);
		await expect(openChest(currentOwner(), String(first))).rejects.toThrow();
		expect(await owned(stocking._id)).toBe(2);

		expect(await openableStocking()).toBe(1);
		const opened = await openChest(currentOwner(), String(first));
		expect(pool.has(opened.item.itemId)).toBe(true);
		expect(opened.upgraded).toBe(false);
		expect(await owned(stocking._id)).toBe(1);
		expect(await owned(opened.item.itemId)).toBe(1);
		expect(await InventoryItemModel.exists({ _id: second })).not.toBeNull();
	});

	test("several open at once, one copy each", async () => {
		await makePools();
		const stocking = await makeStocking();
		await openableStocking();
		const ids = await grantItems(currentOwner(), stocking._id, 5);
		const { errors, results } = await openChests(
			currentOwner(),
			ids.slice(0, 4).map(String)
		);
		expect(errors).toEqual([]);
		expect(results).toHaveLength(4);
		expect(await owned(stocking._id)).toBe(1);
	});

	test("the odds shown are the two Nice pools as one", async () => {
		const pool = await makePools();
		const stocking = await makeStocking();
		await openableStocking();
		const { pools } = await chestContents(String(stocking._id));
		expect(pools).toHaveLength(1);
		expect(pools[0]?.chancePct).toBe(100);
		expect(new Set(pools[0]?.items.map((item) => item.itemId))).toEqual(pool);
		// The items keep the event of their own winter chest.
		expect(NICE.map(seasonOf)).toEqual([
			"Winter 2017",
			"Winter 2017",
			"Winter 2018",
			"Winter 2018",
		]);
	});

	test("the item window has the Open button", () => {
		expect(
			primaryAction({ function: STOCKING_FUNCTION, type: "Miscellaneous" })
		).toBe("open");
	});

	test("the Titanium stocking stays closed", async () => {
		await makePools();
		const titanium = await makeStocking({
			legacyId: TITANIUM_LEGACY_ID,
			quality: "Titanium",
		});
		expect(await openableStocking()).toBe(0);
		expect(await functionOf(titanium._id)).toBe("");
		// Not with the chest function either.
		await StoreItemModel.updateOne(
			{ _id: titanium._id },
			{ $set: { function: STOCKING_FUNCTION } }
		);
		const [id] = await grantItems(currentOwner(), titanium._id, 1);
		await expect(openChest(currentOwner(), String(id))).rejects.toMatchObject({
			code: "COLLECTABLE",
		});
		expect(await owned(titanium._id)).toBe(1);
	});

	test("runs once, whatever dead function it had; another chest stays", async () => {
		const stocking = await makeStocking({ function: "Item_GiftStocking" });
		expect(await openableStocking()).toBe(1);
		expect(await functionOf(stocking._id)).toBe(STOCKING_FUNCTION);
		expect(await openableStocking()).toBe(0);
		await StoreItemModel.updateOne(
			{ _id: stocking._id },
			{ $set: { function: "Chest_Winter2017_Nice" } }
		);
		expect(await openableStocking()).toBe(0);
		expect(await functionOf(stocking._id)).toBe("Chest_Winter2017_Nice");
	});

	test("items nothing uses say so; the stocking that opens keeps its text", async () => {
		const textOf = async (id: unknown) =>
			(await StoreItemModel.findById(id, { description: 1 }).lean())
				?.description;
		const old = await Promise.all(
			UNUSABLE_TEXTS.flatMap(({ from, legacyIds, to }) =>
				legacyIds.map(async (legacyId) => ({
					item: await makeItem({ description: from, legacyId, price: 0 }),
					to,
				}))
			)
		);
		const uses = UNUSABLE_TEXTS[0]?.from;
		const common = await makeStocking({ description: uses });
		expect(await fixUnusableTexts()).toBe(old.length);
		for (const { item, to } of old) {
			// biome-ignore lint/performance/noAwaitInLoops: four small reads
			expect(await textOf(item._id)).toBe(to);
		}
		expect(await textOf(common._id)).toBe(uses);

		// Once only, and a text staff wrote stays.
		expect(await fixUnusableTexts()).toBe(0);
		await StoreItemModel.updateOne(
			{ _id: old[0]?.item._id },
			{ $set: { description: "Staff wrote this." } }
		);
		expect(await fixUnusableTexts()).toBe(0);
		expect(await textOf(old[0]?.item._id)).toBe("Staff wrote this.");
	});
});
