// Backblings (#332): the rows the shop and the game share.
import { describe, expect, test } from "bun:test";

import {
	BACKBLING_FUNCTION_FORMAT,
	BACKBLING_ITEM_TYPE,
	BACKBLING_NAMES,
	BACKBLINGS,
} from "./backblings";
import {
	ITEM_GROUP_TYPES,
	itemKindGroupOf,
	itemKindOf,
} from "./staff-item-kinds";
import { isStrangeableItemType } from "./strange-tools";

const SLUG = /^[a-z][a-z_]{2,22}$/;
const MODEL = /^models\/[a-z0-9_/]+\.mdl$/;

describe("backblings", () => {
	test("every one is there once, with a game file", () => {
		const total = BACKBLINGS.length;
		expect(new Set(BACKBLINGS.map((b) => b.slug)).size).toBe(total);
		expect(new Set(BACKBLINGS.map((b) => b.name)).size).toBe(total);
		expect(new Set(BACKBLINGS.map((b) => b.model)).size).toBe(total);
		expect(Object.keys(BACKBLING_NAMES)).toHaveLength(total);
		for (const { model, slug } of BACKBLINGS) {
			expect(slug).toMatch(SLUG);
			expect(model).toMatch(MODEL);
		}
	});

	test("staff can only pick one of the list", () => {
		for (const { slug } of BACKBLINGS) {
			expect(BACKBLING_FUNCTION_FORMAT.test(slug)).toBe(true);
			expect(itemKindOf(BACKBLING_ITEM_TYPE, slug)).toBe("backbling");
		}
		for (const slug of ["", "nope", "lantern2", "../lantern"]) {
			expect(BACKBLING_FUNCTION_FORMAT.test(slug)).toBe(false);
		}
	});

	test("is a cosmetic, and can be Strange like all with a slot", () => {
		expect(ITEM_GROUP_TYPES.cosmetic).toContain(BACKBLING_ITEM_TYPE);
		expect(itemKindGroupOf(BACKBLING_ITEM_TYPE, "lantern")).toBe("cosmetic");
		expect(isStrangeableItemType(BACKBLING_ITEM_TYPE)).toBe(true);
	});
});
