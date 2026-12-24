import { describe, expect, test } from "bun:test";

import { ITEM_TYPE_COMMANDS, itemTypeMenuLabel } from "./item-type-menu";
import { SHOP_ITEM_CATEGORIES } from "./shop-categories";

const COMMAND = /^[a-z0-9_]{1,24}$/;

describe("item types in the backpack (#234)", () => {
	test("commands are chat words, each for one type", () => {
		const commands = Object.values(ITEM_TYPE_COMMANDS).flat();
		expect(new Set(commands).size).toBe(commands.length);
		for (const command of commands) {
			expect(command).toMatch(COMMAND);
		}
	});

	test("the list shows plurals with the names players see", () => {
		expect(itemTypeMenuLabel("Battle Call")).toBe("Battle Cries");
		expect(itemTypeMenuLabel("Name Dye")).toBe("Name Paints");
		expect(itemTypeMenuLabel("Emote")).toBe("Emotes");
		expect(itemTypeMenuLabel("Spawn Music")).toBe("Spawn Music");
		expect(itemTypeMenuLabel("REM")).toBe("Round End Music");
		expect(itemTypeMenuLabel("Pet Egg")).toBe("Pet Eggs");
		expect(itemTypeMenuLabel("Pet Food")).toBe("Pet Food");
		expect(itemTypeMenuLabel("Player Title")).toBe("Titles");
	});

	test("no two types share a line", () => {
		const labels = SHOP_ITEM_CATEGORIES.map(itemTypeMenuLabel);
		expect(new Set(labels).size).toBe(labels.length);
	});
});
