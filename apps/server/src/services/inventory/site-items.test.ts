// Site items (#933, #1335): the website looks sold for credits are ordinary
// shop items. The ensure job lists each once, holding a copy is owning the
// look, the last copy leaving takes it off, and an unlock bought before
// becomes one copy at the price paid, once.
import { describe, expect, test } from "bun:test";
import {
	SITE_FLAIR_IDS,
	SITE_ITEM_TYPE,
	SITE_WARDROBE_IDS,
	siteItemLegacyId,
} from "@hype/contracts/site-items";
import {
	FlairUnlockModel,
	InventoryItemModel,
	StoreItemModel,
	WardrobeUnlockModel,
} from "@hype/db";

import { listCatalog } from "../commerce/catalog";
import {
	makeUser,
	profileOf,
	race,
	setupTestDb,
} from "../commerce/test-helpers";
import { buyFlair } from "../flair/buy";
import { equipFlair, getMyFlair } from "../flair/flair";
import { ownsFlair } from "../flair/ownership";
import { ownedItemIds, unlockItem } from "../wardrobe/wardrobe";
import { grantItems, sellItem } from "./items";
import { ensureSiteItems, siteItemDefs } from "./site-items";
import { itemiseFlairUnlocks, itemiseWardrobeUnlocks } from "./site-unlocks";

setupTestDb("site-items");

const HAT = "hat-party";
const HAT_PRICE = 3000;
const STANCE = "stance-1";

async function player(credits = 0) {
	const userId = await makeUser({ credits });
	const steamId = (await profileOf(userId))?.steamId ?? "";
	return { steamId, userId };
}

const storeItem = async (id: string, source: "flair" | "wardrobe") => {
	const doc = await StoreItemModel.findOne({
		legacyId: siteItemLegacyId({ id, source }),
	}).lean();
	if (!doc) {
		throw new Error(`${id} is not in the catalogue`);
	}
	return doc;
};

const copies = async (
	p: { userId: unknown },
	id: string,
	source: "flair" | "wardrobe"
) =>
	InventoryItemModel.find({
		itemId: (await storeItem(id, source))._id,
		userId: p.userId,
	}).lean();

describe("the catalogue", () => {
	test("every look has a priced definition of the shop's own type", () => {
		const defs = siteItemDefs(true);
		expect(defs).toHaveLength(SITE_FLAIR_IDS.length + SITE_WARDROBE_IDS.length);
		for (const def of defs) {
			expect(def.type).toBe(SITE_ITEM_TYPE);
			expect(def.price).toBeGreaterThan(0);
			expect(def.name.length).toBeGreaterThan(0);
			expect(def.description.length).toBeGreaterThan(0);
		}
	});

	test("lists each once, the Wardrobe's only while its flag is on", async () => {
		expect(await ensureSiteItems(false)).toBe(SITE_FLAIR_IDS.length);
		expect(await ensureSiteItems(false)).toBe(0);
		expect(await ensureSiteItems(true)).toBe(SITE_WARDROBE_IDS.length);
		const query = { limit: 100, order: 1, page: 1, search: "" };
		const all = await listCatalog({ ...query, category: SITE_ITEM_TYPE });
		expect(all.total).toBe(SITE_FLAIR_IDS.length + SITE_WARDROBE_IDS.length);
		const hats = await listCatalog({
			...query,
			category: SITE_ITEM_TYPE,
			kind: "hat",
		});
		expect(hats.total).toBe(
			SITE_FLAIR_IDS.filter((id) => id.startsWith("hat-")).length
		);
	});
});

describe("owning a look", () => {
	test("a copy lets the player wear it, and selling it takes it off", async () => {
		await ensureSiteItems(true);
		const p = await player();
		await expect(equipFlair(p.steamId, "hat", HAT)).rejects.toThrow();
		const { _id } = await storeItem(HAT, "flair");
		const [first, second] = await grantItems(p, _id, 2, undefined, {
			cause: { origin: "shop" },
			paidPrice: HAT_PRICE,
		});
		expect((await getMyFlair(p.steamId)).owned).toContain(HAT);
		await equipFlair(p.steamId, "hat", HAT);
		await sellItem(p, first ?? "");
		expect((await profileOf(p.userId))?.flair?.hat).toBe(HAT);
		await sellItem(p, second ?? "");
		expect((await profileOf(p.userId))?.flair?.hat).toBeUndefined();
		expect(await ownsFlair(p.steamId, HAT)).toBe(false);
	});

	test("earned Flair stays on when an item leaves", async () => {
		await ensureSiteItems(false);
		const p = await player();
		await FlairUnlockModel.create({ itemId: "hat-crown", steamId: p.steamId });
		await equipFlair(p.steamId, "hat", "hat-crown");
		const { _id } = await storeItem(HAT, "flair");
		const [copy] = await grantItems(p, _id, 1, undefined, {
			cause: { origin: "shop" },
		});
		await sellItem(p, copy ?? "");
		expect((await profileOf(p.userId))?.flair?.hat).toBe("hat-crown");
	});
});

describe("looks bought before", () => {
	test("wait, still owned, until the catalogue has the item", async () => {
		// The tests above listed the items; here the ensure job has not run yet.
		await StoreItemModel.deleteMany({ type: SITE_ITEM_TYPE });
		const p = await player(HAT_PRICE);
		await buyFlair(p.steamId, HAT, "req-wait-0001");
		expect(await itemiseFlairUnlocks()).toBe(0);
		expect(await ownsFlair(p.steamId, HAT)).toBe(true);
	});

	test("become one copy at the price paid, however often it runs", async () => {
		const p = await player(HAT_PRICE);
		await buyFlair(p.steamId, HAT, "req-once-0001");
		await equipFlair(p.steamId, "hat", HAT);
		await ensureSiteItems(false);
		await race(5, () => itemiseFlairUnlocks());
		const rows = await copies(p, HAT, "flair");
		expect(rows).toHaveLength(1);
		expect(rows[0]?.paidPrice).toBe(HAT_PRICE);
		expect(await ownsFlair(p.steamId, HAT)).toBe(true);
		expect((await profileOf(p.userId))?.flair?.hat).toBe(HAT);
	});

	test("a sold copy can be bought again, and an old request only replays", async () => {
		await ensureSiteItems(false);
		const p = await player(HAT_PRICE * 2);
		await buyFlair(p.steamId, HAT, "req-again-0001");
		await itemiseFlairUnlocks(p.steamId);
		await expect(buyFlair(p.steamId, HAT, "req-again-0002")).rejects.toThrow();
		const [copy] = await copies(p, HAT, "flair");
		await sellItem(p, copy?._id ?? "");
		const replay = await buyFlair(p.steamId, HAT, "req-again-0001");
		expect(replay.replayed).toBe(true);
		const again = await buyFlair(p.steamId, HAT, "req-again-0003");
		expect(again.replayed).toBe(false);
		expect(await ownsFlair(p.steamId, HAT)).toBe(true);
	});

	test("Wardrobe unlocks move the same way", async () => {
		const p = await player(100_000);
		await unlockItem(p.userId, STANCE, "req-stance-0001");
		await ensureSiteItems(true);
		expect(await itemiseWardrobeUnlocks()).toBe(1);
		expect(await itemiseWardrobeUnlocks()).toBe(0);
		expect(await ownedItemIds(p.userId)).toEqual([STANCE]);
		const [copy] = await copies(p, STANCE, "wardrobe");
		await sellItem(p, copy?._id ?? "");
		expect(await ownedItemIds(p.userId)).toEqual([]);
		await unlockItem(p.userId, STANCE, "req-stance-0002");
		expect(await ownedItemIds(p.userId)).toEqual([STANCE]);
		const rows = await WardrobeUnlockModel.countDocuments({ userId: p.userId });
		expect(rows).toBe(1);
	});
});
