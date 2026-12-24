import { describe, expect, test } from "bun:test";

import {
	CONSUMABLE_KIND_TYPES,
	CONSUMABLE_TYPE,
	consumableKindOf,
} from "./consumable-kinds";
import { PAINT_CAN_TYPE } from "./item-paint";
import { ITEM_TAG_KINDS, ITEM_TAGS } from "./item-tags";
import { STRANGE_TOOL_KINDS, STRANGE_TOOLS } from "./strange-tools";
import { TITLE_RESIZER_TYPE } from "./title-size";

/** The types the code of each tool goes by, from where that code is. */
const TOOL_TYPES = [
	...ITEM_TAG_KINDS.map((kind) => ITEM_TAGS[kind].type),
	...STRANGE_TOOL_KINDS.map((kind) => STRANGE_TOOLS[kind].type),
	TITLE_RESIZER_TYPE,
];

describe("the sub-categories of Consumable (#1829)", () => {
	test("every tool is under Tools, every Paint Can under Paint Cans", () => {
		for (const type of TOOL_TYPES) {
			expect([type, consumableKindOf(type)?.plural]).toEqual([type, "Tools"]);
		}
		expect(consumableKindOf(PAINT_CAN_TYPE)?.plural).toBe("Paint Cans");
		expect([...CONSUMABLE_KIND_TYPES].sort()).toEqual(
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
});
