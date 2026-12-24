/// <reference types="bun" />

/** The first Titan+ only and limited items (#1811) and the Buffering emote (#297). */
import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { parseEffectFunction } from "@hype/contracts/item-effect-functions";
import { itemEffectOf } from "@hype/contracts/item-effects";
import { TITLE_FUNCTION_FORMAT } from "@hype/contracts/staff-item-kind-title";
import { StoreItemModel } from "@hype/db";

import { shopCatalogFilter } from "../commerce/items";
import { setupInventoryDatabase } from "./inventory.fixtures";
import { ensureShopExclusives, SHOP_EXCLUSIVES } from "./shop-exclusives";
import { BUBBLE_STOCK_ITEMS, TEXT_STOCK_ITEMS } from "./text-item-stock";
import { SHOP_TITLE_ITEMS } from "./title-shop-items";

setupInventoryDatabase();

/** Items that carry a file name, not a text. */
const SOUND_OR_PICTURE = new Set(["Death Cry", "Emote"]);
const PUBLIC = join(import.meta.dir, "../../../../../apps/web/public");

describe("the exclusive items", () => {
	test("own ids and names, clear of the other text items", () => {
		const all = [
			...SHOP_EXCLUSIVES,
			...TEXT_STOCK_ITEMS,
			...BUBBLE_STOCK_ITEMS,
			...SHOP_TITLE_ITEMS,
		];
		expect(new Set(all.map((i) => i.legacyId)).size).toBe(all.length);
		expect(new Set(all.map((i) => i.name)).size).toBe(all.length);
	});

	test("every text and title colour is one the game takes", () => {
		for (const item of SHOP_EXCLUSIVES) {
			if (item.type === "Player Title") {
				expect(item.function, item.name).toMatch(TITLE_FUNCTION_FORMAT);
			} else if (!SOUND_OR_PICTURE.has(item.type)) {
				const spec = itemEffectOf(item.type);
				if (!spec) {
					throw new Error(`${item.name} is not a text item`);
				}
				expect(parseEffectFunction(spec, item.function).ok, item.name).toBe(
					true
				);
			}
		}
	});

	test("the emote's picture is on the site", () => {
		const emote = SHOP_EXCLUSIVES.find((i) => i.type === "Emote");
		expect(existsSync(join(PUBLIC, emote?.image ?? "missing"))).toBe(true);
	});

	test("go on sale once, with their rules", async () => {
		expect(await ensureShopExclusives()).toBe(SHOP_EXCLUSIVES.length);
		expect(await ensureShopExclusives()).toBe(0);
		const ids = SHOP_EXCLUSIVES.map((i) => i.legacyId);
		const count = (rule: Record<string, unknown>) =>
			StoreItemModel.countDocuments({
				...shopCatalogFilter,
				legacyId: { $in: ids },
				...rule,
			});
		expect(await count({})).toBe(SHOP_EXCLUSIVES.length);
		expect(await count({ plusOnly: true })).toBe(3);
		expect(await count({ shopLimit: { $gt: 0 } })).toBe(3);
	});
});
