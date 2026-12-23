/// <reference types="bun" />

/** The AFK Sprite items (#1435): every design once, two of them in the Supply Store. */
import { beforeEach, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
	AFK_SPRITE_KEYS,
	AFK_SPRITE_SLOT_ID,
} from "@hype/contracts/afk-sprites";
import { itemKindOf } from "@hype/contracts/staff-item-kinds";
import { StoreItemModel, SupplyOfferModel } from "@hype/db";

import {
	AFK_SPRITE_ITEMS,
	AFK_SPRITE_OFFERS,
	ensureAfkSpriteOffers,
} from "./afk-sprite-items";
import { setupInventoryDatabase } from "./inventory.fixtures";
import { slotsForType } from "./loadout-slots";
import { ensureReleasedItems } from "./released-items";

const PUBLIC = join(
	import.meta.dir,
	"..",
	"..",
	"..",
	"..",
	"..",
	"apps",
	"web",
	"public"
);

const DURING_CHRISTMAS = new Date("2026-12-24T12:00:00.000Z");
const AFTER_CHRISTMAS = new Date("2027-06-01T12:00:00.000Z");

setupInventoryDatabase();

beforeEach(async () => {
	await SupplyOfferModel.deleteMany({});
});

describe("AFK Sprite items", () => {
	test("one item per design", () => {
		expect(AFK_SPRITE_ITEMS.map((i) => i.function).sort()).toEqual(
			[...AFK_SPRITE_KEYS].sort()
		);
		for (const item of AFK_SPRITE_ITEMS) {
			expect(itemKindOf(item.type, item.function)).toBe("afkSprite");
			expect(existsSync(join(PUBLIC, item.image))).toBe(true);
		}
	});

	test("their own ids and names, at least 8 in the shop", () => {
		expect(new Set(AFK_SPRITE_ITEMS.map((i) => i.legacyId)).size).toBe(
			AFK_SPRITE_ITEMS.length
		);
		expect(new Set(AFK_SPRITE_ITEMS.map((i) => i.name)).size).toBe(
			AFK_SPRITE_ITEMS.length
		);
		expect(AFK_SPRITE_ITEMS.every((i) => i.legacyId < 4600)).toBe(true);
		expect(
			AFK_SPRITE_ITEMS.filter((i) => i.price > 0).length
		).toBeGreaterThanOrEqual(8);
	});

	test("the item fits the AFK sprite slot", () => {
		expect(
			slotsForType(AFK_SPRITE_ITEMS[0]?.type ?? "").map((s) => s.slot)
		).toEqual([AFK_SPRITE_SLOT_ID]);
	});

	test("the two offers sell the items the shop does not", () => {
		expect(AFK_SPRITE_OFFERS.map((o) => String(o.sprite)).sort()).toEqual(
			AFK_SPRITE_ITEMS.filter((i) => i.price === 0)
				.map((i) => i.function)
				.sort()
		);
	});

	test("the offers are made once and staff changes stay", async () => {
		await ensureReleasedItems(AFK_SPRITE_ITEMS);
		expect(await ensureAfkSpriteOffers(DURING_CHRISTMAS)).toBe(2);
		await SupplyOfferModel.updateMany({}, { price: 1 });
		expect(await ensureAfkSpriteOffers(DURING_CHRISTMAS)).toBe(0);

		const offers = await SupplyOfferModel.find({}).lean();
		expect(offers.map((o) => o.price)).toEqual([1, 1]);
		const items = await StoreItemModel.find({}).lean();
		for (const offer of offers) {
			expect(offer).toMatchObject({
				exclusive: true,
				limitPeriod: "offer",
				stockTotal: null,
			});
			const item = items.find(
				(i) => String(i._id) === String(offer.items[0]?.itemId)
			);
			expect(offer.title).toBe(item?.name ?? "");
		}
	});

	test("an offer with the pitch of the old Snowed In art gets the new one", async () => {
		await ensureReleasedItems(AFK_SPRITE_ITEMS);
		await ensureAfkSpriteOffers(DURING_CHRISTMAS);
		const snowedIn = AFK_SPRITE_OFFERS.find((o) => o.sprite === "SnowGlobe");
		await SupplyOfferModel.updateOne(
			{ _id: snowedIn?.id },
			{ pitch: "A snow globe for the long break. Gone when Christmas ends." }
		);
		await ensureAfkSpriteOffers(DURING_CHRISTMAS);
		const offer = await SupplyOfferModel.findById(snowedIn?.id).lean();
		expect(offer?.pitch).toBe(snowedIn?.pitch ?? "");
	});

	test("the Christmas design is not put on sale after Christmas", async () => {
		await ensureReleasedItems(AFK_SPRITE_ITEMS);
		expect(await ensureAfkSpriteOffers(AFTER_CHRISTMAS)).toBe(1);
		const [offer] = await SupplyOfferModel.find({}).lean();
		expect(offer?.currency).toBe("gems");
	});
});
