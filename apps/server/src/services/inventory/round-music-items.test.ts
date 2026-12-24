/// <reference types="bun" />

/** The Round Start Music and Round Music shop items (#305). */
import { describe, expect, test } from "bun:test";
import {
	ROUND_MUSIC,
	ROUND_MUSIC_ITEM_TYPE,
	ROUND_MUSIC_SLOT_ID,
	ROUND_START_MUSIC,
	ROUND_START_MUSIC_ITEM_TYPE,
	ROUND_START_MUSIC_SLOT_ID,
} from "@hype/contracts/round-music";
import { itemKindOf } from "@hype/contracts/staff-item-kinds";

import { slotsForType } from "./loadout-slots";
import { ROUND_MUSIC_ITEMS } from "./round-music-items";

const functionsOf = (type: string) =>
	ROUND_MUSIC_ITEMS.filter((item) => item.type === type).map(
		(item) => item.function
	);

describe("Round Start Music and Round Music items", () => {
	test("one item per track, of the kind the game reads", () => {
		expect(functionsOf(ROUND_START_MUSIC_ITEM_TYPE)).toEqual(
			ROUND_START_MUSIC.map((track) => track.slug)
		);
		expect(functionsOf(ROUND_MUSIC_ITEM_TYPE)).toEqual(
			ROUND_MUSIC.map((track) => track.slug)
		);
		for (const { function: fn, type } of ROUND_MUSIC_ITEMS) {
			expect(itemKindOf(type, fn)).toBe(
				type === ROUND_MUSIC_ITEM_TYPE ? "roundMusic" : "roundStartMusic"
			);
		}
	});

	test("their own ids and names, and a price", () => {
		const total = ROUND_START_MUSIC.length + ROUND_MUSIC.length;
		expect(ROUND_MUSIC_ITEMS).toHaveLength(total);
		expect(new Set(ROUND_MUSIC_ITEMS.map((i) => i.legacyId)).size).toBe(total);
		expect(new Set(ROUND_MUSIC_ITEMS.map((i) => i.name)).size).toBe(total);
		for (const { name, price, type } of ROUND_MUSIC_ITEMS) {
			expect(name.startsWith(`${type}: `)).toBe(true);
			expect(price).toBeGreaterThan(0);
		}
	});

	test("one loadout slot each, and never the other's", () => {
		const slots = (type: string) => slotsForType(type).map((s) => s.slot);
		expect(slots(ROUND_START_MUSIC_ITEM_TYPE)).toEqual([
			ROUND_START_MUSIC_SLOT_ID,
		]);
		expect(slots(ROUND_MUSIC_ITEM_TYPE)).toEqual([ROUND_MUSIC_SLOT_ID]);
	});
});
