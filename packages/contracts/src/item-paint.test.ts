import { describe, expect, test } from "bun:test";

import {
	FOUND_PAINT_HUES,
	foundPaint,
	isColouredTextType,
	isPaintableItemType,
	isTintedItemType,
	PAINTABLE_TYPES,
	paintTintAt,
	parsePaintSpec,
} from "./item-paint";

describe("paintable item types", () => {
	test("words take the colour, trails and backblings are tinted", () => {
		for (const type of PAINTABLE_TYPES) {
			expect(isPaintableItemType(type)).toBe(true);
			expect(isColouredTextType(type)).toBe(!isTintedItemType(type));
		}
		expect(isPaintableItemType("Limited Name Tag")).toBe(true);
	});

	test("nothing else takes paint", () => {
		for (const type of [
			"Passive Name Tag",
			"Building Title",
			"Chat Dye",
			"Emote",
			"Custom Weapon",
			"",
			null,
		]) {
			expect(isPaintableItemType(type)).toBe(false);
		}
	});
});

describe("found paints (#309)", () => {
	test("every hue is a valid colour that is never dark", () => {
		for (let hue = 0; hue < FOUND_PAINT_HUES; hue += 1) {
			const { spec } = foundPaint(hue);
			expect(parsePaintSpec(spec)).toBe(spec);
			const rgb = paintTintAt(spec);
			expect(Math.max(...rgb)).toBe(255);
			expect(Math.min(...rgb)).toBeGreaterThanOrEqual(102);
		}
		expect(foundPaint(0).spec).toBe("FF6666");
		expect(foundPaint(120).spec).toBe("66FF66");
	});
});

test("a tint is the paint's colour, white without a paint", () => {
	expect(paintTintAt("336699")).toEqual([51, 102, 153]);
	expect(paintTintAt("pulse 2 FF0000 0000FF", 1)).toEqual([0, 0, 255]);
	for (const none of [null, undefined, "", "sprites/trail.vmt"]) {
		expect(paintTintAt(none)).toEqual([255, 255, 255]);
	}
});
