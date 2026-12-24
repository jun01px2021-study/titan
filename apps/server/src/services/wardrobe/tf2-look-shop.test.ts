// One new Unusual effect, taunt and stance (#1888), from the unlock to the
// figure: paid once at the price of its kind, a copy in the inventory, worn,
// and never a tile in the shop.
import { describe, expect, test } from "bun:test";
import { SITE_ITEM_TYPE } from "@hype/contracts/site-items";
import { InventoryItemModel, StoreItemModel } from "@hype/db";

import { setTestEnv } from "../../testing/test-env";
import {
	makeUser,
	profileOf,
	race,
	setupTestDb,
	testDbUrl,
} from "../commerce/test-helpers";
import { writeLookFiles } from "./testing/looks";

setTestEnv({
	DATABASE_URL: testDbUrl("tf2-looks"),
	JOBS_ENABLED: "false",
	TF2_CATALOG_DIR: writeLookFiles(),
});
const { isShopItem, shopCatalogFilter } = await import("../commerce/items");
const { siteStoreItems } = await import("../inventory/site-items");
const { itemiseWardrobeUnlocks } = await import("../inventory/site-unlocks");
const { tf2LookItemId } = await import("../inventory/tf2-look-items");
const { equipWardrobe, takeOffLostWardrobe } = await import("./equip");
const { getCatalog, getWardrobe, ownedItemIds, setGoal, unlockItem } =
	await import("./wardrobe");

setupTestDb("tf2-looks");

const WARDROBE_ITEM = /^Site_Wardrobe:/;
const key = () => crypto.randomUUID();
const NEW = [
	{ hours: 60, id: "unusual-34", kind: "unusual" },
	{ hours: 10, id: "taunt-463", kind: "taunt" },
	{ hours: 3, id: "stance-stand_item1-heavy", kind: "stance" },
] as const;

describe("a TF2 look", () => {
	test.each(NEW)("$id: unlocked, in the inventory, worn", async (look) => {
		const { hours, id, kind } = look;
		const userId = await makeUser({ credits: 100_000 });
		const { priceCents } = await unlockItem(userId, id, key());
		expect(priceCents).toBe(hours * 600);
		expect((await profileOf(userId))?.credits).toBe(100_000 - hours * 600);
		expect(await itemiseWardrobeUnlocks(userId)).toBe(1);

		const copies = await InventoryItemModel.find({ userId }).lean();
		expect(copies.map(({ itemId }) => String(itemId))).toEqual([
			String(tf2LookItemId(id)),
		]);
		expect(
			await StoreItemModel.findById(tf2LookItemId(id)).lean()
		).toMatchObject({
			function: `Site_Wardrobe:${id}`,
			price: hours * 600,
			type: SITE_ITEM_TYPE,
		});

		expect(await equipWardrobe(userId, kind, id)).toEqual({
			equipped: { [kind]: id },
		});
		const mine = await getWardrobe(userId);
		expect(mine.owned).toEqual([id]);
		expect(mine.equipped).toEqual({ [kind]: id });
		expect(mine.items.find((item) => item.id === id)).toMatchObject({
			hours,
			kind,
		});
	});

	test("the last copy leaving takes it off", async () => {
		const userId = await makeUser({ credits: 100_000 });
		await unlockItem(userId, "taunt-463", key());
		await itemiseWardrobeUnlocks(userId);
		await equipWardrobe(userId, "taunt", "taunt-463");
		await InventoryItemModel.deleteMany({ userId });
		expect(await takeOffLostWardrobe(userId)).toBe(1);
		expect((await getWardrobe(userId)).equipped).toEqual({});
	});

	test("two players at once share one store item", async () => {
		const id = "unusual-57";
		const users = await Promise.all([
			makeUser({ credits: 50_000 }),
			makeUser({ credits: 50_000 }),
		]);
		const { failed } = await race(2, (i) =>
			unlockItem(users[i] as (typeof users)[number], id, key())
		);
		expect(failed).toEqual([]);
		expect(await Promise.all(users.map((u) => ownedItemIds(u)))).toEqual([
			[id],
			[id],
		]);
		expect(
			await StoreItemModel.countDocuments({ function: `Site_Wardrobe:${id}` })
		).toBe(1);
	});

	test("without the credits nothing is written", async () => {
		const userId = await makeUser({ credits: 100 });
		await expect(unlockItem(userId, "unusual-56", key())).rejects.toMatchObject(
			{
				code: "INSUFFICIENT_FUNDS",
			}
		);
		expect((await siteStoreItems("wardrobe", ["unusual-56"])).size).toBe(0);
	});

	test("can be the goal; one TF2 does not have can't", async () => {
		const userId = await makeUser();
		await setGoal(userId, "stance-winner");
		const mine = await getWardrobe(userId);
		expect(mine.goal).toBe("stance-winner");
		expect(mine.items.some(({ id }) => id === "stance-winner")).toBe(true);
		await expect(setGoal(userId, "unusual-99999")).rejects.toMatchObject({
			code: "ITEM_NOT_FOUND",
		});
		await expect(
			equipWardrobe(userId, "taunt", "taunt-463")
		).rejects.toMatchObject({ code: "NOT_OWNED" });
	});
});

describe("the lists", () => {
	test("the shop shows none of them, the full list all", async () => {
		const rows = await StoreItemModel.find({
			function: WARDROBE_ITEM,
		}).lean();
		expect(rows.length).toBeGreaterThan(0);
		expect(rows.filter((row) => isShopItem(row as never))).toEqual([]);
		expect(
			await StoreItemModel.countDocuments({
				...shopCatalogFilter,
				function: WARDROBE_ITEM,
			})
		).toBe(0);
		const ids = new Set((await getCatalog()).items.map(({ id }) => id));
		for (const { id } of NEW) {
			expect(ids.has(id)).toBe(true);
		}
		expect(ids.has("stance-1")).toBe(true);
	});
});
