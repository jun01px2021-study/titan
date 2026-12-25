/// <reference types="bun" />

/** The Mini Hat shop items (#1998). */
import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
	MINI_HAT_ITEM_TYPE,
	MINI_HAT_SLOT_IDS,
	MINI_HATS,
} from "@hype/contracts/mini-hats";
import { itemKindOf } from "@hype/contracts/staff-item-kinds";
import { UNUSUAL_TITLE_CHANCE_PCT } from "@hype/contracts/unusual-effects";

import { doc } from "../../testing/docs";
import { BACKBLING_ITEMS } from "./backbling-items";
import { slotsForType } from "./loadout-slots";
import { MINI_HAT_ITEMS } from "./mini-hat-items";
import { PET_TITLE_ITEMS } from "./pet-title-items";

const PUBLIC = join(import.meta.dir, "../../../../web/public");

describe("Mini Hat items", () => {
	test("one item per row, of the kind the game reads", () => {
		expect(MINI_HAT_ITEMS.map((item) => item.function)).toEqual(
			MINI_HATS.map((hat) => hat.slug)
		);
		for (const { function: fn, image, type } of MINI_HAT_ITEMS) {
			expect(type).toBe(MINI_HAT_ITEM_TYPE);
			expect(itemKindOf(type, fn)).toBe("miniHat");
			expect([image, existsSync(join(PUBLIC, image ?? "none"))]).toEqual([
				image,
				true,
			]);
		}
	});

	test("their own ids and names, and a price", () => {
		const others = [...BACKBLING_ITEMS, ...PET_TITLE_ITEMS];
		const all = [...others, ...MINI_HAT_ITEMS];
		expect(new Set(all.map((i) => i.legacyId)).size).toBe(all.length);
		expect(new Set(all.map((i) => i.name)).size).toBe(all.length);
		for (const { name, price } of MINI_HAT_ITEMS) {
			expect(name.startsWith(`${MINI_HAT_ITEM_TYPE}: `)).toBe(true);
			expect(price).toBeGreaterThan(0);
		}
	});

	test("six loadout slots: three on the pet, three on the buildings", () => {
		expect(slotsForType(MINI_HAT_ITEM_TYPE).map((s) => s.slot)).toEqual([
			...MINI_HAT_SLOT_IDS,
		]);
	});

	test("the loadout page of the docs has their number, prices and odds", () => {
		const page = doc("economy/loadout.mdx");
		expect(page).toContain(`There are **${MINI_HATS.length}** in the`);
		for (const { price, quality } of MINI_HAT_ITEMS) {
			expect(page).toContain(
				`| ${quality} | $${(price / 100).toFixed(2)} credits |`
			);
		}
		expect(page).toContain(
			`A mini hat from a chest has a **${UNUSUAL_TITLE_CHANCE_PCT}%** chance`
		);
	});
});
