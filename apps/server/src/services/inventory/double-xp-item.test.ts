// The Double XP cheat code as an item (#264): the catalogue step adds it once
// and puts it in no shop; on the website it starts, extends and is refused
// exactly as in game, and only used copies are consumed.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import {
	CheatCodeLockModel,
	CheatCodeModel,
	InventoryItemModel,
	StoreItemModel,
} from "@hype/db";
import { DOUBLE_XP_CHEAT_KEY } from "@hype/game-contract";

import { shopCatalogFilter } from "../commerce/items";
import { activeDoubleXp } from "../game/economy/double-xp";
import { primaryAction, sellPrice } from "./catalog";
import {
	DOUBLE_XP_ID,
	DOUBLE_XP_ITEM,
	ensureDoubleXpItem,
} from "./double-xp-item";
import {
	currentOwner,
	makeItem,
	setupInventoryDatabase,
} from "./inventory.fixtures";
import { grantItems } from "./testing";
import { applyItem } from "./use";

const MINUTE_MS = 60_000;

setupInventoryDatabase();

beforeAll(async () => {
	await Promise.all(
		[CheatCodeModel, CheatCodeLockModel].map((m) =>
			m.createCollection().then(() => m.syncIndexes())
		)
	);
}, 60_000);

beforeEach(async () => {
	await Promise.all([
		CheatCodeModel.deleteMany({}),
		CheatCodeLockModel.deleteMany({}),
	]);
});

describe("the catalogue row", () => {
	test("is added once, says how long it runs and is not on sale", async () => {
		expect(await ensureDoubleXpItem()).toBe(1);
		expect(await ensureDoubleXpItem()).toBe(0);
		const row = await StoreItemModel.findOne({ legacyId: DOUBLE_XP_ID }).lean();
		expect(row).toMatchObject({ function: DOUBLE_XP_ITEM.function, price: 0 });
		expect(row?.description).toContain("for 30 minutes");
		expect(await StoreItemModel.countDocuments(shopCatalogFilter)).toBe(0);
		expect(sellPrice(DOUBLE_XP_ITEM)).toBe(0);
	});

	test("keeps what staff changed later", async () => {
		await ensureDoubleXpItem();
		await StoreItemModel.updateOne({ legacyId: DOUBLE_XP_ID }, { price: 500 });
		expect(await ensureDoubleXpItem()).toBe(0);
		const row = await StoreItemModel.findOne({ legacyId: DOUBLE_XP_ID }).lean();
		expect(row?.price).toBe(500);
	});
});

describe("used on the website", () => {
	test("starts, a second one adds its time, and at the limit it is kept", async () => {
		const owner = currentOwner();
		const item = await makeItem({ ...DOUBLE_XP_ITEM });
		expect(primaryAction(DOUBLE_XP_ITEM)).toBe("use");
		const [first, second, third] = await grantItems(owner, item._id, 3);

		const used = await applyItem(owner, String(first));
		expect(used).toEqual({
			consumed: true,
			message:
				"Double XP is on. All XP you earn counts twice for the next 30 minutes.",
		});
		const row = await CheatCodeModel.findOne({ userId: owner.userId }).lean();
		expect(row).toMatchObject({
			eventId: `site:${String(first)}`,
			key: DOUBLE_XP_CHEAT_KEY,
			seconds: 1800,
			serverId: null,
			steamId: owner.steamId,
		});
		const started = await activeDoubleXp(owner.userId);
		expect(started?.until).toEqual(row?.expiresAt as Date);

		await applyItem(owner, String(second));
		const extended = await activeDoubleXp(owner.userId);
		expect(
			(extended?.until.getTime() ?? 0) - (started?.until.getTime() ?? 0)
		).toBe(30 * MINUTE_MS);
		expect(await CheatCodeModel.countDocuments()).toBe(1);

		// At the longest time allowed, whatever the clock did in between.
		await CheatCodeModel.updateOne(
			{ userId: owner.userId },
			{ expiresAt: new Date(Date.now() + 61 * MINUTE_MS) }
		);
		await expect(applyItem(owner, String(third))).rejects.toMatchObject({
			code: "CHEAT_CAPPED",
			message: expect.stringContaining("The item was not consumed."),
		});
		const left = await InventoryItemModel.find({ userId: owner.userId }).lean();
		expect(left.map((copy) => String(copy._id))).toEqual([String(third)]);
	});

	test("one copy used twice at once starts one code", async () => {
		const owner = currentOwner();
		const item = await makeItem({ ...DOUBLE_XP_ITEM });
		const [id] = await grantItems(owner, item._id);
		const results = await Promise.allSettled([
			applyItem(owner, String(id)),
			applyItem(owner, String(id)),
		]);
		expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
		const rows = await CheatCodeModel.find({ userId: owner.userId }).lean();
		expect(rows.map((r) => r.seconds)).toEqual([1800]);
	});
});
