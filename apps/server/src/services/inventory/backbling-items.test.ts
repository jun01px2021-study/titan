/// <reference types="bun" />

/** The Backbling shop items (#332). */
import { describe, expect, test } from "bun:test";
import {
	BACKBLING_ITEM_TYPE,
	BACKBLING_SLOT_ID,
	BACKBLINGS,
} from "@hype/contracts/backblings";
import { itemKindOf } from "@hype/contracts/staff-item-kinds";

import { BACKBLING_ITEMS } from "./backbling-items";
import { slotsForType } from "./loadout-slots";

describe("Backbling items", () => {
	test("one item per row, of the kind the game reads", () => {
		expect(BACKBLING_ITEMS.map((item) => item.function)).toEqual(
			BACKBLINGS.map((backbling) => backbling.slug)
		);
		for (const { function: fn, type } of BACKBLING_ITEMS) {
			expect(type).toBe(BACKBLING_ITEM_TYPE);
			expect(itemKindOf(type, fn)).toBe("backbling");
		}
	});

	test("their own ids and names, and a price", () => {
		const total = BACKBLINGS.length;
		expect(new Set(BACKBLING_ITEMS.map((i) => i.legacyId)).size).toBe(total);
		expect(new Set(BACKBLING_ITEMS.map((i) => i.name)).size).toBe(total);
		for (const { name, price } of BACKBLING_ITEMS) {
			expect(name.startsWith(`${BACKBLING_ITEM_TYPE}: `)).toBe(true);
			expect(price).toBeGreaterThan(0);
		}
	});

	test("one loadout slot of its own", () => {
		expect(slotsForType(BACKBLING_ITEM_TYPE).map((s) => s.slot)).toEqual([
			BACKBLING_SLOT_ID,
		]);
	});
});
