import { describe, expect, test } from "bun:test";

import {
	compareTypeFilters,
	filterBaseType,
	itemFilterKeys,
	kindFilter,
	typeFilterName,
	typeFilterOf,
	typeFilterTest,
} from "./item-type-filter";
import {
	SITE_ITEM_TYPE,
	SITE_LOOK_TYPES,
	SITE_THEME_TYPE,
	siteFlairImage,
} from "./site-items";

const HATS = kindFilter("hat");
const THEMES = kindFilter("theme");
const hat = { image: siteFlairImage("hat-party"), type: SITE_ITEM_TYPE };
const theme = { type: SITE_THEME_TYPE };

describe("the one type filter (#1781)", () => {
	test("everything worn on the site is under Site Look and under its kind", () => {
		expect(itemFilterKeys(hat)).toEqual([SITE_ITEM_TYPE, HATS]);
		expect(itemFilterKeys(theme)).toEqual([SITE_ITEM_TYPE, THEMES]);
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
		expect(typeFilterOf("site look.namestyle")).toBe("Site Look.nameStyle");
		expect(typeFilterOf("Battle Cry")).toBe("Battle Call");
		expect(typeFilterOf("Custom Weapon")).toBe("Weapon");
		expect(typeFilterOf("")).toBe("");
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
