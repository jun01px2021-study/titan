import { describe, expect, test } from "bun:test";

import { CONSUMABLE_KINDS, CONSUMABLE_TYPE } from "./consumable-kinds";
import {
	compareTypeFilters,
	filterBaseType,
	itemFilterKeys,
	kindFilter,
	kindOfFilter,
	kindsOfType,
	typeFilterName,
	typeFilterOf,
	typeFilterTest,
} from "./item-type-filter";
import {
	SITE_ITEM_TYPE,
	SITE_LOOK_TYPES,
	SITE_THEME_TYPE,
	siteFlairImage,
	WEBSITE_THEME_TYPE,
} from "./site-items";
import { findWardrobeItem } from "./wardrobe-catalog";

const HATS = kindFilter("hat");
const THEMES = kindFilter("theme");
const TOOLS = kindFilter("tool", CONSUMABLE_TYPE);
const PAINT = kindFilter("paint", CONSUMABLE_TYPE);
const hat = { image: siteFlairImage("hat-party"), type: SITE_ITEM_TYPE };
const theme = { type: SITE_THEME_TYPE };

describe("the one type filter (#1781)", () => {
	test("everything worn on the site is under Site Look and under its kind", () => {
		expect(itemFilterKeys(hat)).toEqual([SITE_ITEM_TYPE, HATS]);
		expect(itemFilterKeys(theme)).toEqual([SITE_ITEM_TYPE, THEMES]);
		expect(itemFilterKeys({ type: WEBSITE_THEME_TYPE })).toEqual([
			SITE_ITEM_TYPE,
			kindFilter("siteTheme"),
		]);
		expect(itemFilterKeys({ type: "Trail" })).toEqual(["Trail"]);
		expect(itemFilterKeys({ type: "" })).toEqual([]);
		for (const type of SITE_LOOK_TYPES) {
			expect(itemFilterKeys({ type })[0]).toBe(SITE_ITEM_TYPE);
		}
	});

	test("a list shows the type, or one kind of it", () => {
		expect(typeFilterTest("")(hat)).toBe(true);
		expect(typeFilterTest("site look")(hat)).toBe(true);
		expect(typeFilterTest(HATS)(hat)).toBe(true);
		expect(typeFilterTest(THEMES)(hat)).toBe(false);
		expect(typeFilterTest(HATS)(theme)).toBe(false);
		expect(typeFilterTest("Trail")(theme)).toBe(false);
		expect(typeFilterTest("Battle Cry")({ type: "Battle Call" })).toBe(true);
	});

	test("old links and other cases ask for the same", () => {
		expect(typeFilterOf("Profile Theme")).toBe(THEMES);
		expect(typeFilterOf("profile theme")).toBe(THEMES);
		expect(typeFilterOf("Site Theme")).toBe("Site Look.siteTheme");
		expect(typeFilterOf("site look.namestyle")).toBe("Site Look.nameStyle");
		expect(typeFilterOf("Battle Cry")).toBe("Battle Call");
		expect(typeFilterOf("Custom Weapon")).toBe("Weapon");
		expect(typeFilterOf("")).toBe("");
	});

	test("stances, taunts and animated avatars are Poses (#1968)", () => {
		const POSES = kindFilter("pose");
		for (const id of ["stance-1", "taunt-kazotsky", "avatar-laugh"] as const) {
			const image = findWardrobeItem(id)?.image;
			expect(itemFilterKeys({ image, type: SITE_ITEM_TYPE })).toEqual([
				SITE_ITEM_TYPE,
				POSES,
			]);
		}
		for (const old of ["stance", "taunt", "avatar"]) {
			expect(typeFilterOf(kindFilter(old))).toBe(POSES);
			expect(kindOfFilter(kindFilter(old))).toBeNull();
		}
		expect(typeFilterName(POSES)).toBe("Site Look: Poses");
	});

	test("players read the kind behind its type", () => {
		expect(typeFilterName(THEMES)).toBe("Site Look: Profile themes");
		expect(typeFilterName(SITE_ITEM_TYPE)).toBe("Site Look");
		expect(typeFilterName("Battle Call")).toBe("Battle Cry");
		expect(filterBaseType(HATS)).toBe(SITE_ITEM_TYPE);
		expect(filterBaseType("Trail")).toBe("Trail");
	});

	test("the kinds follow their type, in the order of the shop", () => {
		const values = ["Trail", HATS, "Badge", THEMES, SITE_ITEM_TYPE];
		expect(values.sort(compareTypeFilters)).toEqual([
			"Badge",
			SITE_ITEM_TYPE,
			THEMES,
			HATS,
			"Trail",
		]);
	});
});

describe("tools and Paint Cans under Consumable (#1829)", () => {
	test("each is under Consumable and under its sub-category, never its own type", () => {
		for (const { id, types } of CONSUMABLE_KINDS) {
			for (const type of types) {
				expect(itemFilterKeys({ type })).toEqual([
					CONSUMABLE_TYPE,
					kindFilter(id, CONSUMABLE_TYPE),
				]);
			}
		}
		expect(itemFilterKeys({ type: CONSUMABLE_TYPE })).toEqual([
			CONSUMABLE_TYPE,
		]);
		expect(itemFilterKeys({ type: "Name Tag" })).toEqual(["Name Tag"]);
	});

	test("Consumable lists all of them, a sub-category only its own", () => {
		for (const type of [CONSUMABLE_TYPE, "Strangifier", "Paint Can"]) {
			expect(typeFilterTest(CONSUMABLE_TYPE)({ type })).toBe(true);
		}
		expect(typeFilterTest(TOOLS)({ type: "Strangifier" })).toBe(true);
		expect(typeFilterTest(TOOLS)({ type: "Paint Can" })).toBe(false);
		expect(typeFilterTest(TOOLS)({ type: CONSUMABLE_TYPE })).toBe(false);
		expect(typeFilterTest(PAINT)({ type: "Paint Can" })).toBe(true);
	});

	test("an old link opens the sub-category its type is in now", () => {
		expect(typeFilterOf("Strangifier")).toBe(TOOLS);
		expect(typeFilterOf("naming tag")).toBe(TOOLS);
		expect(typeFilterOf("Paint Can")).toBe(PAINT);
		expect(typeFilterOf("consumable.PAINT")).toBe(PAINT);
		expect(typeFilterOf("Name Tag")).toBe("Name Tag");
	});

	test("the names, the type behind them and the order of the chips", () => {
		expect(typeFilterName(TOOLS)).toBe("Consumable: Tools");
		expect(typeFilterName(PAINT)).toBe("Consumable: Paint Cans");
		expect(filterBaseType(PAINT)).toBe(CONSUMABLE_TYPE);
		expect(kindOfFilter(TOOLS)?.id).toBe("tool");
		expect(kindOfFilter("Consumable.hat")).toBeNull();
		expect(kindsOfType(CONSUMABLE_TYPE).map(({ id }) => id)).toEqual([
			"tool",
			"paint",
		]);
		expect(kindsOfType("Trail")).toEqual([]);
		expect(
			[PAINT, "Death Cry", TOOLS, CONSUMABLE_TYPE].sort(compareTypeFilters)
		).toEqual([CONSUMABLE_TYPE, TOOLS, PAINT, "Death Cry"]);
	});
});
