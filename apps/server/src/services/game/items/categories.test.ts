// The item types the game's menus are built from (#234): every category of the
// website once, every loadout slot once, in a shape titan-items can hold.
import { describe, expect, test } from "bun:test";

import { SHOWN_SHOP_ITEM_CATEGORIES } from "@hype/contracts/shop-categories";
import { ItemCategoriesResponse, LOADOUT_SLOTS } from "@hype/game-contract";

import { ITEM_CATEGORY_LIST } from "./categories";

const { categories } = ITEM_CATEGORY_LIST;
const of = (type: string) => categories.find((c) => c.type === type);

describe("item categories for the game (#234)", () => {
	test("is the website's category list, in its order", () => {
		expect(ItemCategoriesResponse.parse(ITEM_CATEGORY_LIST)).toEqual(
			ITEM_CATEGORY_LIST
		);
		expect(categories.map((c) => c.type)).toEqual([
			...SHOWN_SHOP_ITEM_CATEGORIES,
		]);
	});

	// Medals are earned, never sold, so they are in no category: titan-items
	// knows their slot by itself (#204). Pets have no shop price either (#1608).
	test("every loadout slot but the medal's and the pet's is in one category", () => {
		const keys = categories.flatMap((c) => c.slots.map((slot) => slot.key));
		expect([...keys, "medal", "pet"].sort()).toEqual(
			Object.keys(LOADOUT_SLOTS).sort()
		);
	});

	test("a type has its name, line, commands and slots", () => {
		expect(of("Battle Call")).toMatchObject({
			commands: ["bca"],
			label: "Battle Cries",
			name: "Battle Cry",
		});
		expect(of("Trail")?.slots).toEqual([
			{ key: "trail", label: "Trail", text: false },
		]);
		expect(of("Join Message")?.slots).toEqual([
			{ key: "joinmessage", label: "Join Message", text: true },
		]);
		expect(of("Trash")?.slots).toEqual([]);
	});

	// titan-items/slots.sp SLOT_COUNT, and the answer in one titan-api read.
	test("the game can hold the list", () => {
		expect(Object.keys(LOADOUT_SLOTS).length).toBeLessThanOrEqual(112);
		expect(JSON.stringify(ITEM_CATEGORY_LIST).length).toBeLessThan(16_000);
	});
});
