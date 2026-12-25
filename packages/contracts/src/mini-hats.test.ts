// Mini hats (#1998): the rows the shop, the site and the game share, and the
// stack they make.
import { describe, expect, test } from "bun:test";

import {
	BUILDING_HAT_SLOT_IDS,
	isMiniHatSlot,
	isMiniHatType,
	MINI_HAT_FUNCTION_FORMAT,
	MINI_HAT_ITEM_TYPE,
	MINI_HAT_LIMIT,
	MINI_HAT_NAMES,
	MINI_HAT_SINK,
	MINI_HAT_SLOT_IDS,
	MINI_HATS,
	miniHatOf,
	miniHatTower,
	PET_HAT_SLOT_IDS,
} from "./mini-hats";
import {
	ITEM_GROUP_TYPES,
	itemKindGroupOf,
	itemKindOf,
} from "./staff-item-kinds";
import { unusualRollEffects } from "./unusual-effect-list";
import { canBeUnusual } from "./unusual-effects";

const SLUG = /^[a-z][a-z_]+(?:_\d+)?$/;
const MODEL = /^models\/[a-z0-9_/]+\.mdl$/;
const WIDTH = 10;

describe("mini hats", () => {
	test("every one is there once, with a game file and a size", () => {
		const total = MINI_HATS.length;
		expect(total).toBeGreaterThanOrEqual(30);
		expect(new Set(MINI_HATS.map((hat) => hat.slug)).size).toBe(total);
		expect(new Set(MINI_HATS.map((hat) => hat.name)).size).toBe(total);
		expect(new Set(MINI_HATS.map((hat) => hat.model)).size).toBe(total);
		expect(Object.keys(MINI_HAT_NAMES)).toHaveLength(total);
		for (const { fit, height, model, slug } of MINI_HATS) {
			expect(slug).toMatch(SLUG);
			expect(model).toMatch(MODEL);
			expect([slug, fit > 0 && height > 0]).toEqual([slug, true]);
			expect(miniHatOf(slug)?.slug).toBe(slug);
		}
		expect(miniHatOf("nope")).toBeNull();
		expect(miniHatOf(null)).toBeNull();
	});

	test("staff can only pick one of the list", () => {
		for (const { slug } of MINI_HATS) {
			expect(MINI_HAT_FUNCTION_FORMAT.test(slug)).toBe(true);
			expect(itemKindOf(MINI_HAT_ITEM_TYPE, slug)).toBe("miniHat");
			expect(itemKindGroupOf(MINI_HAT_ITEM_TYPE, slug)).toBe("cosmetic");
		}
		for (const slug of ["", "nope", "dueler2", "../dueler"]) {
			expect(MINI_HAT_FUNCTION_FORMAT.test(slug)).toBe(false);
		}
		expect(ITEM_GROUP_TYPES.cosmetic).toContain(MINI_HAT_ITEM_TYPE);
	});

	test("are not the hats of the site's avatar", () => {
		expect(isMiniHatType(MINI_HAT_ITEM_TYPE)).toBe(true);
		for (const type of ["Hat", "Avatar Hat", "Wardrobe Hat", null]) {
			expect(isMiniHatType(type)).toBe(false);
		}
	});

	test("have three slots for the pet and three for the buildings", () => {
		expect(PET_HAT_SLOT_IDS).toHaveLength(MINI_HAT_LIMIT);
		expect(BUILDING_HAT_SLOT_IDS).toHaveLength(MINI_HAT_LIMIT);
		expect(new Set(MINI_HAT_SLOT_IDS).size).toBe(2 * MINI_HAT_LIMIT);
		expect(MINI_HAT_SLOT_IDS.every(isMiniHatSlot)).toBe(true);
		expect(isMiniHatSlot(100)).toBe(false);
	});

	test("can be Unusual, with the effects of a hat", () => {
		expect(canBeUnusual(MINI_HAT_ITEM_TYPE)).toBe(true);
		expect(unusualRollEffects(MINI_HAT_ITEM_TYPE)).toEqual(
			unusualRollEffects("Emote")
		);
	});
});

describe("a stack of mini hats", () => {
	test("has three at most", () => {
		expect(miniHatTower(MINI_HATS.slice(0, 5), WIDTH)).toHaveLength(
			MINI_HAT_LIMIT
		);
		expect(miniHatTower([], WIDTH)).toEqual([]);
	});

	test("never has one hat inside another", () => {
		for (const [row, first] of MINI_HATS.entries()) {
			const second = MINI_HATS[(row + 1) % MINI_HATS.length] ?? first;
			const [low, high] = miniHatTower([first, second], WIDTH);
			if (!(low && high)) {
				throw new Error("no stack");
			}
			const bottomOf = (one: typeof low) => one.z + one.hat.base * one.scale;
			const topOf = (one: typeof low) =>
				bottomOf(one) + one.hat.height * one.scale;
			// The lowest one sinks a little into what it stands on.
			expect(bottomOf(low)).toBeCloseTo(
				-MINI_HAT_SINK * first.height * low.scale
			);
			// The next one sinks a little into it, and no more than that.
			const into = topOf(low) - bottomOf(high);
			expect(into).toBeCloseTo(
				MINI_HAT_SINK * (first.height * low.scale + second.height * high.scale)
			);
			expect(topOf(high)).toBeGreaterThan(topOf(low));
		}
	});
});
