// Every earned look is a real item (#438): what the battle pass, achievements,
// contracts, birthdays and events give becomes one copy in the inventory that
// stays with its player. Looks that are still a surprise are not in the item
// list. Season items: ./season-items.test.ts.
// Requires the local replica set: bun test apps/server/src/services/flair
import { describe, expect, test } from "bun:test";
import { isKeepsakeItem } from "@hype/contracts/item-schema";
import { SITE_FLAIR_IDS, siteItemLegacyId } from "@hype/contracts/site-items";
import {
	FlairUnlockModel,
	InventoryItemModel,
	NotificationModel,
	ProfileModel,
	StoreItemModel,
} from "@hype/db";

import { isAllowedTarget, searchTargets } from "../chemistry/targets";
import {
	makeUser,
	profileOf,
	race,
	setupTestDb,
} from "../commerce/test-helpers";
import { slotIntoCollection } from "../inventory/collection";
import { inCollectionBook } from "../inventory/collection-sections";
import { sellItem } from "../inventory/items";
import { ensureSiteItems } from "../inventory/site-items";
import { itemiseFlairUnlocks } from "../inventory/site-unlocks";
import { giftBlockReason, isFlairLocked } from "../market/tradable";
import { assertNoMedals } from "../medals/locked";
import { equipFlair, getMyFlair } from "./flair";
import { ownsFlair } from "./ownership";

setupTestDb("flair-earned-items");

const NOW = new Date("2026-12-24T12:00:00Z");
/** 1,000 kills. */
const EARNED = "backdrop-caution";

const storeItem = (id: string) =>
	StoreItemModel.findOne({
		legacyId: siteItemLegacyId({ id, source: "flair" }),
	}).lean();

async function player(kills = 0) {
	const userId = await makeUser();
	const steamId = (await profileOf(userId))?.steamId ?? "";
	await ProfileModel.updateOne({ steamId }, { $set: { "stats.kills": kills } });
	return { steamId, userId };
}

const copies = async (
	{ userId }: Awaited<ReturnType<typeof player>>,
	id: string
) =>
	InventoryItemModel.find({
		itemId: (await storeItem(id))?._id,
		userId,
	}).lean();

describe("an earned look", () => {
	test("becomes one copy, worn all along, with no second message", async () => {
		await ensureSiteItems(NOW);
		const p = await player(1200);
		await equipFlair(p.steamId, "backdrop", EARNED, NOW);
		await race(4, () => itemiseFlairUnlocks());
		expect(await copies(p, EARNED)).toHaveLength(1);
		expect(await ownsFlair(p.steamId, EARNED)).toBe(true);
		expect((await getMyFlair(p.steamId, NOW)).owned).toEqual([EARNED]);
		expect((await profileOf(p.userId))?.flair?.backdrop).toBe(EARNED);
		expect(
			await NotificationModel.countDocuments({
				recipientId: p.userId,
				type: "flair.season-reward",
			})
		).toBe(0);
	});

	test("stays with its player: no sale, trade, stake or gift", async () => {
		await ensureSiteItems(NOW);
		const p = await player(1200);
		await getMyFlair(p.steamId, NOW);
		await itemiseFlairUnlocks(p.steamId);
		const item = await storeItem(EARNED);
		expect(item).toMatchObject({
			isGiftable: false,
			isMarketable: false,
			isTradable: false,
			price: 0,
			type: "Site Look",
		});
		expect(isKeepsakeItem(item ?? {})).toBe(true);
		expect(isFlairLocked({ function: item?.function })).toBe(true);
		expect(item && giftBlockReason(item)).not.toBeNull();
		await expect(assertNoMedals([item?._id ?? ""])).rejects.toMatchObject({
			code: "NOT_TRADABLE",
		});
		const [copy] = await copies(p, EARNED);
		await expect(sellItem(p, copy?._id ?? "")).rejects.toThrow();
	});

	test("the collection book and Chemistry Sets refuse it", async () => {
		await ensureSiteItems(NOW);
		const p = await player(1200);
		await getMyFlair(p.steamId, NOW);
		await itemiseFlairUnlocks(p.steamId);
		const item = await storeItem(EARNED);
		if (!item) {
			throw new Error("no store item");
		}
		const [copy] = await copies(p, EARNED);
		await expect(slotIntoCollection(p, copy?._id ?? "")).rejects.toMatchObject({
			code: "LOOK_NOT_COLLECTABLE",
			status: 409,
		});
		expect(await copies(p, EARNED)).toHaveLength(1);
		expect(inCollectionBook(item)).toBe(false);
		expect(isAllowedTarget(item)).toBe(false);
		const found = await searchTargets(item.name);
		expect(found.map((def) => String(def._id))).not.toContain(String(item._id));
	});

	test("a copy the player deleted is not given again", async () => {
		await ensureSiteItems(NOW);
		const p = await player(1200);
		await getMyFlair(p.steamId, NOW);
		await itemiseFlairUnlocks(p.steamId);
		await InventoryItemModel.deleteMany({ userId: p.userId });
		expect((await getMyFlair(p.steamId, NOW)).owned).toEqual([]);
		await expect(
			equipFlair(p.steamId, "backdrop", EARNED, NOW)
		).rejects.toMatchObject({ code: "FLAIR_NOT_OWNED" });
		expect(await itemiseFlairUnlocks(p.steamId)).toBe(0);
	});
});

describe("surprises", () => {
	test("a later birthday hat waits for its year", async () => {
		await StoreItemModel.deleteMany({});
		await ensureSiteItems(NOW);
		expect(await storeItem("hat-birthday-2026")).not.toBeNull();
		expect(await storeItem("hat-birthday-2027")).toBeNull();
		await ensureSiteItems(new Date("2027-01-01T12:00:00Z"));
		expect(await storeItem("hat-birthday-2027")).not.toBeNull();
	});

	test("an event look waits for its first owner, who wears it meanwhile", async () => {
		const banner = "banner-legend-1";
		await FlairUnlockModel.deleteMany({ itemId: banner });
		await StoreItemModel.deleteMany({});
		await ensureSiteItems(NOW);
		expect(await storeItem(banner)).toBeNull();
		const p = await player();
		await FlairUnlockModel.create({
			itemId: banner,
			source: "event",
			steamId: p.steamId,
		});
		expect(await itemiseFlairUnlocks()).toBe(0);
		expect(await ownsFlair(p.steamId, banner)).toBe(true);
		await ensureSiteItems(NOW);
		expect(await itemiseFlairUnlocks()).toBe(1);
		expect(await copies(p, banner)).toHaveLength(1);
		expect(await storeItem("banner-legend-2")).toBeNull();
	});
});

test("rows without an account do not hold up the ones behind them", async () => {
	await ensureSiteItems(NOW);
	await FlairUnlockModel.deleteMany({});
	const looks = SITE_FLAIR_IDS.slice(0, 50);
	await FlairUnlockModel.insertMany(
		Array.from({ length: 11 }, (_, i) =>
			looks.map((itemId) => ({ itemId, steamId: `nobody-${i}` }))
		).flat()
	);
	const p = await player();
	await FlairUnlockModel.create({ itemId: EARNED, steamId: p.steamId });
	expect(await itemiseFlairUnlocks()).toBe(1);
	expect(await copies(p, EARNED)).toHaveLength(1);
});
