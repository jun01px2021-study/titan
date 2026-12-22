import { describe, expect, test } from "bun:test";

import {
	skinsFileSchema,
	tauntsFileSchema,
	unusualsFileSchema,
	WEAR_NAMES,
	WEARS,
	wearFromDecimal,
} from "./skin";

describe("wears", () => {
	test("the game's five decimals are the five wears", () => {
		expect([0.2, 0.4, 0.6, 0.8, 1].map(wearFromDecimal)).toEqual([...WEARS]);
		// As a 32-bit float reads back.
		expect(wearFromDecimal(Math.fround(0.6))).toBe(3);
	});

	test("anything else is no wear", () => {
		expect(wearFromDecimal(0)).toBeUndefined();
		expect(wearFromDecimal(1.4)).toBeUndefined();
		expect(wearFromDecimal(Number.NaN)).toBeUndefined();
	});

	test("every wear has a name", () => {
		expect(WEARS.map((wear) => WEAR_NAMES[wear])).toHaveLength(5);
	});
});

describe("published files", () => {
	test("a skin needs a name and at least one wear", () => {
		const skin = {
			grade: null,
			name: "Test Skin",
			picture: null,
			weapons: [200],
			wears: [1, 5],
		};
		const file = (entry: unknown) => ({
			legacy: { "15000": { skin: 1, weapon: 200 } },
			skins: { "1": entry },
			v: 1,
		});
		expect(skinsFileSchema.safeParse(file(skin)).success).toBe(true);
		expect(
			skinsFileSchema.safeParse(file({ ...skin, wears: [] })).success
		).toBe(false);
		expect(skinsFileSchema.safeParse(file({ ...skin, name: "" })).success).toBe(
			false
		);
	});

	test("a taunt needs a class, and all three effect lists must be there", () => {
		const taunt = { classes: [], name: "Test Taunt", picture: null };
		expect(
			tauntsFileSchema.safeParse({ items: { "1": taunt }, v: 1 }).success
		).toBe(false);
		expect(
			unusualsFileSchema.safeParse({ hat: {}, taunt: {}, v: 1 }).success
		).toBe(false);
	});
});
