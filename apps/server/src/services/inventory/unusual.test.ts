// Unusual items (#1449, #1722, #1727): the roll (their types only, the effects
// of each type only, about the shown chance), the copy a chest gives, and that
// the effect stays with the copy.
import { describe, expect, test } from "bun:test";

import { AFK_SPRITE_SLOT_KEY } from "@hype/contracts/afk-sprites";
import {
	BUILDING_TITLE_SLOT_ID,
	BUILDING_TITLE_SLOT_KEY,
} from "@hype/contracts/building-titles";
import { unusualRollEffects } from "@hype/contracts/unusual-effect-list";
import {
	UNUSUAL_ITEM_TYPES,
	UNUSUAL_TITLE_CHANCE_PCT,
} from "@hype/contracts/unusual-effects";
import {
	BANK_COPY_FIELDS,
	InventoryItemModel,
	ITEM_COPY_FIELDS,
	LoadoutSlotModel,
	ProfileModel,
} from "@hype/db";
import { LOADOUT_SLOTS } from "@hype/game-contract";
import { loadLoadoutSection } from "../game/items/loadout-section";
import { openChest } from "./chests";
import {
	currentOwner,
	makeItem,
	setupInventoryDatabase,
} from "./inventory.fixtures";
import { inventoryCopies } from "./item-copies";
import { grantItems } from "./testing";
import { rollUnusual } from "./unusual";

setupInventoryDatabase();

describe("rollUnusual", () => {
	test("never for another kind of item", () => {
		for (const type of ["Hud Title", "Name Tag", "Taunt Reaction", null]) {
			for (let i = 0; i < 500; i += 1) {
				expect(rollUnusual({ type })).toBeUndefined();
			}
		}
	});

	test("each type at the shown chance, from its own effects", () => {
		const rolls = 20_000;
		expect(UNUSUAL_ITEM_TYPES).toHaveLength(8);
		for (const { type } of UNUSUAL_ITEM_TYPES) {
			const effects = new Set(unusualRollEffects(type).map(({ id }) => id));
			let hits = 0;
			for (let i = 0; i < rolls; i += 1) {
				const id = rollUnusual({ type });
				if (id !== undefined) {
					hits += 1;
					expect(effects.has(id)).toBe(true);
				}
			}
			// About 6.5 standard deviations either side.
			const pct = (hits / rolls) * 100;
			expect(Math.abs(pct - UNUSUAL_TITLE_CHANCE_PCT)).toBeLessThan(1);
		}
	});
});

describe("an Unusual copy", () => {
	test("the chest's result and the copy it gives agree", async () => {
		const owner = currentOwner();
		// A pool of one title: every opening rolls it.
		const chest = await makeItem({ function: "Chest_Summer2017" });
		await makeItem({ legacyId: 1600, type: "Player Title" });
		const chests = await grantItems(owner, chest._id, 12);
		for (const id of chests) {
			// biome-ignore lint/performance/noAwaitInLoops: each open is its own transaction
			const opened = await openChest(owner, String(id));
			const copy = await InventoryItemModel.findById(opened.inventoryId).lean();
			expect(copy?.unusual ?? null).toBe(opened.unusual?.id ?? null);
			// The result card shows the copy: its serial, level and effect.
			expect(opened.item.serial).toBe(copy?.serial);
			expect(opened.item.level ?? null).toBe(opened.level ?? null);
			expect(opened.item.unusual ?? null).toEqual(opened.unusual ?? null);
		}
	});

	test("is carried by every move, and read for a trade", async () => {
		expect(ITEM_COPY_FIELDS).toContain("unusual");
		expect(BANK_COPY_FIELDS).toContain("unusual");
		// A title's size (#1676) moves with the copy the same way.
		expect(ITEM_COPY_FIELDS).toContain("titleSize");
		expect(BANK_COPY_FIELDS).toContain("titleSize");
		// And its owner's name and line, and its Strange count (#1358).
		for (const field of ["customName", "customText", "strange"] as const) {
			expect(ITEM_COPY_FIELDS).toContain(field);
			expect(BANK_COPY_FIELDS).toContain(field);
		}
		const owner = currentOwner();
		const title = await makeItem({ type: "Player Title" });
		const [plain, unusual] = await grantItems(owner, title._id, 2);
		await InventoryItemModel.updateOne(
			{ _id: unusual },
			{ $set: { unusual: 13 } }
		);
		const copies = await inventoryCopies([plain, unusual], null);
		expect(copies.get(String(plain))?.unusual).toBeUndefined();
		expect(copies.get(String(unusual))?.unusual?.id).toBe(13);
	});

	test("an emote and an AFK sprite give the game their effect (#1727)", async () => {
		const owner = currentOwner();
		const slots = [
			{ key: "emote1", type: "Emote" },
			{ key: AFK_SPRITE_SLOT_KEY, type: "AFK Sprite" },
		];
		await Promise.all(
			slots.map(async ({ key, type }) => {
				const item = await makeItem({ function: "Sandvich", type });
				const [copy] = await grantItems(owner, item._id, 1);
				await InventoryItemModel.updateOne(
					{ _id: copy },
					{ $set: { unusual: 13 } }
				);
				await LoadoutSlotModel.create({
					itemId: item._id,
					preset: 0,
					slot: LOADOUT_SLOTS[key]?.id,
					userId: owner.userId,
				});
			})
		);
		const section = await loadLoadoutSection({
			profile: await ProfileModel.findOne({ userId: owner.userId }).lean(),
			steamId: owner.steamId,
			userId: owner.userId,
		} as unknown as Parameters<typeof loadLoadoutSection>[0]);
		for (const { key } of slots) {
			expect(section.slots[key]).toMatchObject({
				function: "Sandvich",
				unusual: "hat superrare_burning1",
			});
		}
	});

	test("gives the game its effect while worn", async () => {
		const owner = currentOwner();
		const title = await makeItem({ type: "Building Title" });
		const [, copy] = await grantItems(owner, title._id, 2);
		await LoadoutSlotModel.create({
			itemId: title._id,
			preset: 0,
			slot: BUILDING_TITLE_SLOT_ID,
			userId: owner.userId,
		});
		const worn = async () => {
			const section = await loadLoadoutSection({
				profile: await ProfileModel.findOne({ userId: owner.userId }).lean(),
				steamId: owner.steamId,
				userId: owner.userId,
			} as unknown as Parameters<typeof loadLoadoutSection>[0]);
			return section.slots[BUILDING_TITLE_SLOT_KEY];
		};
		expect(await worn()).not.toHaveProperty("unusual");
		await InventoryItemModel.updateOne(
			{ _id: copy },
			{ $set: { unusual: 13 } }
		);
		expect(await worn()).toMatchObject({ unusual: "hat superrare_burning1" });
	});
});
