/// <reference types="bun" />

/** The Emote items (#1837): own ids and names, a function the game reads, a picture for each. */
import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { itemKindOf } from "@hype/contracts/staff-item-kinds";
import { StoreItemModel } from "@hype/db";

import { EMOTE_ITEMS, ensureEmoteItems } from "./emote-items";
import { setupInventoryDatabase } from "./inventory.fixtures";

const PUBLIC = join(import.meta.dir, "../../../../../apps/web/public");
const SPRITE_NAME = /^[A-Za-z]{3,24}$/;

setupInventoryDatabase();

describe("Emote items", () => {
	test("each has its own id, name, sprite and picture", () => {
		for (const key of ["legacyId", "name", "function", "image"] as const) {
			expect(new Set(EMOTE_ITEMS.map((i) => i[key])).size, key).toBe(
				EMOTE_ITEMS.length
			);
		}
		for (const item of EMOTE_ITEMS) {
			expect(item.function).toMatch(SPRITE_NAME);
			expect(itemKindOf(item.type, item.function)).toBe("emote");
			expect(item.price).toBeGreaterThan(0);
			expect(existsSync(join(PUBLIC, item.image)), item.image).toBe(true);
		}
	});

	test("they are added once", async () => {
		await StoreItemModel.deleteMany({});
		expect(await ensureEmoteItems()).toBe(EMOTE_ITEMS.length);
		expect(await ensureEmoteItems()).toBe(0);
	});
});
