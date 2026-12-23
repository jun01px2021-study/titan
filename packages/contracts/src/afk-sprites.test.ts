import { describe, expect, test } from "bun:test";

import {
	AFK_SPRITE_FUNCTION_FORMAT,
	AFK_SPRITE_ITEM_TYPE,
	AFK_SPRITE_KEYS,
	afkSpriteImage,
	isAfkSprite,
	isAfkSpriteItemType,
} from "./afk-sprites";

describe("AFK sprites (#1435)", () => {
	test("its own type", () => {
		expect(isAfkSpriteItemType(AFK_SPRITE_ITEM_TYPE)).toBe(true);
		expect(isAfkSpriteItemType("Limited AFK Sprite")).toBe(true);
		expect(isAfkSpriteItemType("Emote")).toBe(false);
		expect(isAfkSpriteItemType(null)).toBe(false);
	});

	test("its function is one whole design; the free moon is not an item", () => {
		for (const sprite of AFK_SPRITE_KEYS) {
			expect(isAfkSprite(sprite)).toBe(true);
			expect(AFK_SPRITE_FUNCTION_FORMAT.test(sprite)).toBe(true);
		}
		for (const wrong of ["", "sandvich", "Moon", "Coffee Snore", "toString"]) {
			expect(isAfkSprite(wrong)).toBe(false);
			expect(AFK_SPRITE_FUNCTION_FORMAT.test(wrong)).toBe(false);
		}
	});

	test("every design has a picture of its own", () => {
		expect(afkSpriteImage("Classic_Outline")).toBe(
			"art/items/afk-classic-outline.webp"
		);
		expect(new Set(AFK_SPRITE_KEYS.map(afkSpriteImage)).size).toBe(
			AFK_SPRITE_KEYS.length
		);
	});
});
