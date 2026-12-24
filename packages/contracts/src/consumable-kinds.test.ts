import { describe, expect, test } from "bun:test";

import {
	CONSUMABLE_KIND_TYPES,
	CONSUMABLE_TYPE,
	consumableKindOf,
	consumableTypes,
	shopCategoryOf,
} from "./consumable-kinds";
import { PAINT_CAN_TYPE } from "./item-paint";
import { ITEM_TYPE_EXPLANATIONS } from "./item-schema";
import { ITEM_TAG_KINDS, ITEM_TAGS } from "./item-tags";
import { SHOP_CATEGORIES } from "./shop-categories";
import { STRANGE_TOOL_KINDS, STRANGE_TOOLS } from "./strange-tools";
import { TITLE_RESIZER_TYPE } from "./title-size";
import { WEAPON_KIT_KINDS, WEAPON_KITS } from "./weapon-kits";

/** The types the code of each tool goes by, from where that code is. */
const TOOL_TYPES = [
	...ITEM_TAG_KINDS.map((kind) => ITEM_TAGS[kind].type),
	...STRANGE_TOOL_KINDS.map((kind) => STRANGE_TOOLS[kind].type),
	TITLE_RESIZER_TYPE,
	...WEAPON_KIT_KINDS.map((kind) => WEAPON_KITS[kind].type),
];

describe("the sub-categories of Consumable (#1829)", () => {
	test("every tool is under Tools, every Paint Can under Paint Cans", () => {
		for (const type of TOOL_TYPES) {
			expect([type, consumableKindOf(type)?.plural]).toEqual([type, "Tools"]);
		}
		expect(consumableKindOf(PAINT_CAN_TYPE)?.plural).toBe("Paint Cans");
		expect<string[]>([...CONSUMABLE_KIND_TYPES].sort()).toEqual(
			[...TOOL_TYPES, PAINT_CAN_TYPE].sort()
		);
	});

	test("what is used in the game and the tags worn in chat are neither", () => {
		for (const type of [
			CONSUMABLE_TYPE,
			"Limited Name Tag",
			"Name Tag",
			"Signature Name Tag",
			"",
			null,
		]) {
			expect(consumableKindOf(type)).toBeNull();
		}
	});

	test("the shop has none of them as a category of its own", () => {
		const nested = new Set<string>(CONSUMABLE_KIND_TYPES);
		expect(SHOP_CATEGORIES.filter((type) => nested.has(type))).toEqual([]);
		// The explanation of an item that is used on another item says "Use it".
		// Such a type is a tool: list it in TOOL_TYPES (./consumable-kinds).
		const usedOnItems = Object.keys(ITEM_TYPE_EXPLANATIONS).filter((type) =>
			ITEM_TYPE_EXPLANATIONS[type]?.startsWith("Use it ")
		);
		expect(usedOnItems.sort()).toEqual([...CONSUMABLE_KIND_TYPES].sort());
	});

	test("Consumable lists all of them, a sub-category only its own", () => {
		expect(consumableTypes()).toEqual([
			CONSUMABLE_TYPE,
			...CONSUMABLE_KIND_TYPES,
		]);
		expect(consumableTypes("hat")).toEqual(consumableTypes());
		expect(consumableTypes("paint")).toEqual([PAINT_CAN_TYPE]);
		expect(consumableTypes("tool")).toHaveLength(TOOL_TYPES.length);
	});

	test("each is in the shop's Consumable category", () => {
		for (const type of [CONSUMABLE_TYPE, ...CONSUMABLE_KIND_TYPES]) {
			expect(shopCategoryOf(type)).toBe(CONSUMABLE_TYPE);
		}
		expect(shopCategoryOf("Name Tag")).toBe("Name Tag");
		expect(shopCategoryOf(null)).toBe("");
	});
});
