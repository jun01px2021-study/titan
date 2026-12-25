/// <reference types="bun" />

/** The grand prizes of The Hunt (#2027): in the catalog, never on sale, ready to be won. */
import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { parseEffectFunction } from "@hype/contracts/item-effect-functions";
import { itemEffectOf } from "@hype/contracts/item-effects";
import { TITLE_ITEM_IMAGE } from "@hype/contracts/player-titles";
import { TITLE_FUNCTION_FORMAT } from "@hype/contracts/staff-item-kind-title";
import { StoreItemModel } from "@hype/db";

import { shopCatalogFilter } from "../commerce/items";
import { freePrizes } from "../hunt/prizes";
import { ensureHuntPrizeItems, HUNT_PRIZE_ITEMS } from "./hunt-prize-items";
import { setupInventoryDatabase } from "./inventory.fixtures";

setupInventoryDatabase();

const PUBLIC = join(import.meta.dir, "../../../../../apps/web/public");
const itemOf = (type: string) => {
	const item = HUNT_PRIZE_ITEMS.find((one) => one.type === type);
	if (!item) {
		throw new Error(`no prize of type ${type}`);
	}
	return item;
};

describe("the prizes of The Hunt", () => {
	test("at least six, each with its own id and name", () => {
		expect(HUNT_PRIZE_ITEMS.length).toBeGreaterThanOrEqual(6);
		for (const key of ["legacyId", "name"] as const) {
			const values = new Set(HUNT_PRIZE_ITEMS.map((item) => item[key]));
			expect(values.size).toBe(HUNT_PRIZE_ITEMS.length);
		}
	});

	test("every picture drawn for a prize is on the site", () => {
		for (const { image, name } of HUNT_PRIZE_ITEMS) {
			if (image !== TITLE_ITEM_IMAGE) {
				expect(existsSync(join(PUBLIC, image)), name).toBe(true);
			}
		}
	});

	test("the gravestone and the title have a function the game takes", () => {
		const stone = itemOf("Gravestone Message");
		const spec = itemEffectOf(stone.type);
		if (!spec) {
			throw new Error("a gravestone message is not a text item");
		}
		expect(parseEffectFunction(spec, stone.function).ok).toBe(true);
		expect(itemOf("Player Title").function).toMatch(TITLE_FUNCTION_FORMAT);
	});

	test("added once, never on sale, and free to be a prize", async () => {
		expect(await ensureHuntPrizeItems()).toBe(HUNT_PRIZE_ITEMS.length);
		expect(await ensureHuntPrizeItems()).toBe(0);
		const legacyId = { $in: HUNT_PRIZE_ITEMS.map((item) => item.legacyId) };
		expect(
			await StoreItemModel.countDocuments({
				$and: [shopCatalogFilter, { legacyId }],
			})
		).toBe(0);
		const free = (await freePrizes()).map((item) => item.name);
		for (const { name } of HUNT_PRIZE_ITEMS) {
			expect(free).toContain(name);
		}
	});
});
