/// <reference types="bun" />

/** The Mention Sound shop items (#2013). */
import { describe, expect, test } from "bun:test";
import {
	FREE_MENTION_SOUNDS,
	MENTION_SOUND_ITEM_TYPE,
	MENTION_SOUND_SLOT_ID,
	MENTION_SOUNDS,
} from "@hype/contracts/mention-sounds";
import { itemKindOf } from "@hype/contracts/staff-item-kinds";

import { isEquippableType, slotsForType } from "./loadout-slots";
import { MENTION_SOUND_ITEMS } from "./mention-sound-items";

describe("Mention Sound items", () => {
	test("one item per sound of our own, of the kind the game reads", () => {
		expect(MENTION_SOUND_ITEMS.map((item) => item.function)).toEqual(
			MENTION_SOUNDS.map((sound) => sound.slug)
		);
		for (const { function: fn, name, price, type } of MENTION_SOUND_ITEMS) {
			expect(type).toBe(MENTION_SOUND_ITEM_TYPE);
			expect(itemKindOf(type, fn)).toBe("mentionSound");
			expect(name.startsWith(`${MENTION_SOUND_ITEM_TYPE}: `)).toBe(true);
			expect(price).toBeGreaterThan(0);
		}
	});

	test("the free sounds named after apps are never items", () => {
		const free = new Set<string>(
			FREE_MENTION_SOUNDS.map((sound) => sound.slug)
		);
		for (const { function: fn, name } of MENTION_SOUND_ITEMS) {
			expect(free.has(fn)).toBe(false);
			for (const app of FREE_MENTION_SOUNDS) {
				expect(name).not.toContain(app.name);
			}
		}
	});

	test("their own ids and names, and one loadout slot", () => {
		const total = MENTION_SOUNDS.length;
		expect(new Set(MENTION_SOUND_ITEMS.map((i) => i.legacyId)).size).toBe(
			total
		);
		expect(new Set(MENTION_SOUND_ITEMS.map((i) => i.name)).size).toBe(total);
		expect(slotsForType(MENTION_SOUND_ITEM_TYPE).map((s) => s.slot)).toEqual([
			MENTION_SOUND_SLOT_ID,
		]);
		expect(isEquippableType(MENTION_SOUND_ITEM_TYPE)).toBe(true);
	});
});
