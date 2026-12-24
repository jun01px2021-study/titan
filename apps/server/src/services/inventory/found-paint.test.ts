// Painted finds (#309): only paintable items roll, about as often as the chest
// says, always a colour that shows, and the copy a chest gives carries it.
import { describe, expect, test } from "bun:test";

import {
	CUSTOM_PAINT_KEY,
	FOUND_PAINT_CHANCE_PCT,
	PAINTABLE_TYPES,
	parsePaintSpec,
} from "@hype/contracts/item-paint";
import { InventoryItemModel } from "@hype/db";
import { openChest } from "./chests";
import { rollPaint } from "./found-paint";
import {
	currentOwner,
	makeItem,
	setupInventoryDatabase,
} from "./inventory.fixtures";
import { grantItems as grantWithCause } from "./items";
import { grantItems, TEST_CAUSE } from "./testing";

setupInventoryDatabase();

describe("rollPaint", () => {
	test("never for another kind of item, never for Titanium", () => {
		for (const item of [
			{ quality: "Rare", type: "Emote" },
			{ quality: "Rare", type: "Passive Name Tag" },
			{ quality: "Titanium", type: "Trail" },
			{ quality: "Rare", type: null },
		]) {
			for (let i = 0; i < 500; i += 1) {
				expect(rollPaint(item)).toBeUndefined();
			}
		}
	});

	test("each paintable type at the shown chance", () => {
		const rolls = 20_000;
		for (const type of PAINTABLE_TYPES) {
			let hits = 0;
			for (let i = 0; i < rolls; i += 1) {
				const paint = rollPaint({ quality: "Rare", type });
				if (paint) {
					hits += 1;
					expect(paint.key).toBe(CUSTOM_PAINT_KEY);
					expect(parsePaintSpec(paint.spec)).toBe(paint.spec);
				}
			}
			// About 6.5 standard deviations either side.
			const pct = (hits / rolls) * 100;
			expect(Math.abs(pct - FOUND_PAINT_CHANCE_PCT)).toBeLessThan(1);
		}
	});
});

test("the copy keeps the paint it is made with, and one without it has none", async () => {
	const owner = currentOwner();
	const trail = await makeItem({ type: "Trail" });
	const paint = { key: CUSTOM_PAINT_KEY, spec: "FF6666" };
	const [painted] = await grantWithCause(owner, trail._id, 1, undefined, {
		cause: TEST_CAUSE,
		paint,
	});
	const [plain] = await grantItems(owner, trail._id, 1);
	const read = (id: unknown) => InventoryItemModel.findById(id).lean();
	expect((await read(painted))?.paint).toMatchObject(paint);
	expect((await read(painted))?.paint?.at).toBeInstanceOf(Date);
	expect((await read(plain))?.paint ?? null).toBeNull();
});

test("a chest's painted trail is the copy its result shows", async () => {
	const owner = currentOwner();
	// A pool of one trail: every opening rolls it.
	const chest = await makeItem({ function: "Chest_Summer2017" });
	await makeItem({ legacyId: 1600, type: "Trail" });
	for (const id of await grantItems(owner, chest._id, 12)) {
		// biome-ignore lint/performance/noAwaitInLoops: each open is its own transaction
		const opened = await openChest(owner, String(id));
		const copy = await InventoryItemModel.findById(opened.inventoryId).lean();
		expect(opened.item.paint?.spec ?? null).toBe(copy?.paint?.spec ?? null);
	}
});
