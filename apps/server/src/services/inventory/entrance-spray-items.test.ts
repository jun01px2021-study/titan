/// <reference types="bun" />

/** The Entrance Theme (#303) and Spray Sound (#306) shop items. */
import { describe, expect, test } from "bun:test";
import {
	ENTRANCE_THEME_ITEM_TYPE,
	ENTRANCE_THEME_SLOT_ID,
	ENTRANCE_THEMES,
	SPRAY_SOUND_ITEM_TYPE,
	SPRAY_SOUND_SLOT_ID,
	SPRAY_SOUNDS,
} from "@hype/contracts/entrance-spray-sounds";
import { itemKindOf } from "@hype/contracts/staff-item-kinds";

import { ENTRANCE_SPRAY_ITEMS } from "./entrance-spray-items";
import { slotsForType } from "./loadout-slots";

const functionsOf = (type: string) =>
	ENTRANCE_SPRAY_ITEMS.filter((item) => item.type === type).map(
		(item) => item.function
	);

describe("Entrance Theme and Spray Sound items", () => {
	test("one item per sound, of the kind the game reads", () => {
		expect(functionsOf(ENTRANCE_THEME_ITEM_TYPE)).toEqual(
			ENTRANCE_THEMES.map((sound) => sound.slug)
		);
		expect(functionsOf(SPRAY_SOUND_ITEM_TYPE)).toEqual(
			SPRAY_SOUNDS.map((sound) => sound.slug)
		);
		for (const { function: fn, type } of ENTRANCE_SPRAY_ITEMS) {
			expect(itemKindOf(type, fn)).toBe(
				type === ENTRANCE_THEME_ITEM_TYPE ? "entranceTheme" : "spraySound"
			);
		}
	});

	test("their own ids and names, and a price", () => {
		const total = ENTRANCE_THEMES.length + SPRAY_SOUNDS.length;
		expect(ENTRANCE_SPRAY_ITEMS).toHaveLength(total);
		expect(new Set(ENTRANCE_SPRAY_ITEMS.map((i) => i.legacyId)).size).toBe(
			total
		);
		expect(new Set(ENTRANCE_SPRAY_ITEMS.map((i) => i.name)).size).toBe(total);
		for (const { name, price, type } of ENTRANCE_SPRAY_ITEMS) {
			expect(name.startsWith(`${type}: `)).toBe(true);
			expect(price).toBeGreaterThan(0);
		}
	});

	test("one loadout slot each", () => {
		const slots = (type: string) => slotsForType(type).map((s) => s.slot);
		expect(slots(ENTRANCE_THEME_ITEM_TYPE)).toEqual([ENTRANCE_THEME_SLOT_ID]);
		expect(slots(SPRAY_SOUND_ITEM_TYPE)).toEqual([SPRAY_SOUND_SLOT_ID]);
	});
});
