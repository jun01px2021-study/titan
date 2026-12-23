// A season item is a real inventory item (#1506): once earned, one copy,
// marked New, is in the inventory with one notification; players who earned it
// before get it once; it stays with its player. Who earns it is the campaign's
// rule (../challenges/santa-hat-to-pack.test.ts).
import { beforeEach, describe, expect, test } from "bun:test";
import { siteItemFunction, siteItemLegacyId } from "@hype/contracts/site-items";
import {
	FlairUnlockModel,
	InventoryItemModel,
	type mongoose,
	NotificationModel,
	StoreItemModel,
} from "@hype/db";

import {
	makeUser,
	profileOf,
	race,
	setupTestDb,
} from "../commerce/test-helpers";
import { sellItem } from "../inventory/items";
import { ensureSiteItems } from "../inventory/site-items";
import {
	itemiseEarnedFlair,
	itemiseFlairUnlocks,
} from "../inventory/site-unlocks";
import { giftBlockReason, isFlairLocked } from "../market/tradable";
import { assertNoMedals } from "../medals/locked";
import { equipFlair } from "./flair";
import { ownsFlair } from "./ownership";

setupTestDb("flair-season-items");

type Id = mongoose.Types.ObjectId;

const SANTA = "hat-santa-2026";

beforeEach(async () => {
	await ensureSiteItems();
});

async function player() {
	const userId = (await makeUser()) as Id;
	const steamId = (await profileOf(userId))?.steamId ?? "";
	return { steamId, userId };
}

const storeItem = async () => {
	const doc = await StoreItemModel.findOne({
		legacyId: siteItemLegacyId({ id: SANTA, source: "flair" }),
	}).lean();
	if (!doc) {
		throw new Error("the hat is not in the catalogue");
	}
	return doc;
};

const copies = async (userId: Id) =>
	InventoryItemModel.find({ itemId: (await storeItem())._id, userId }).lean();

const news = (userId: Id) =>
	NotificationModel.countDocuments({
		recipientId: userId,
		type: "flair.season-reward",
	});

/** What the campaign's payout does: the unlock, then the copy. */
async function earn(p: Awaited<ReturnType<typeof player>>) {
	await FlairUnlockModel.updateOne(
		{ itemId: SANTA, steamId: p.steamId },
		{ $setOnInsert: { source: "contract" } },
		{ upsert: true }
	);
	return await itemiseEarnedFlair(p, SANTA);
}

describe("earning the hat", () => {
	test("puts one new copy in the inventory, with one notification", async () => {
		const p = await player();
		expect(await earn(p)).toBe(true);
		expect(await earn(p)).toBe(false);
		await itemiseFlairUnlocks();
		const rows = await copies(p.userId);
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({ unseen: true });
		expect(await news(p.userId)).toBe(1);
		expect(await ownsFlair(p.steamId, SANTA)).toBe(true);
	});

	test("does not put it on: the player does", async () => {
		const p = await player();
		await earn(p);
		expect((await profileOf(p.userId))?.flair?.hat).toBeUndefined();
		await equipFlair(p.steamId, "hat", SANTA);
		expect((await profileOf(p.userId))?.flair?.hat).toBe(SANTA);
	});
});

describe("players who earned it before", () => {
	test("get one copy, however often the job runs", async () => {
		const p = await player();
		await FlairUnlockModel.create({
			itemId: SANTA,
			source: "contract",
			steamId: p.steamId,
		});
		await race(5, () => itemiseFlairUnlocks());
		await itemiseFlairUnlocks();
		expect(await copies(p.userId)).toHaveLength(1);
		expect(await news(p.userId)).toBe(1);
	});
});

describe("the hat stays with its player", () => {
	test("no sale, trade, stake or gift", async () => {
		const p = await player();
		await earn(p);
		const item = await storeItem();
		expect(item).toMatchObject({
			isGiftable: false,
			isMarketable: false,
			isTradable: false,
			price: 0,
		});
		expect(isFlairLocked(item)).toBe(true);
		expect(giftBlockReason(item)).not.toBeNull();
		await expect(assertNoMedals([item._id])).rejects.toMatchObject({
			code: "NOT_TRADABLE",
		});
		const [copy] = await copies(p.userId);
		await expect(sellItem(p, copy?._id ?? "")).rejects.toThrow();
	});

	test("a look sold for credits is not locked", () => {
		const sold = siteItemFunction({ id: "hat-party", source: "flair" });
		expect(isFlairLocked({ function: sold })).toBe(false);
	});
});
