import { describe, expect, test } from "bun:test";

import {
	ITEM_TYPE_NAMES,
	ITEM_TYPE_PLURALS,
	itemTypeName,
	itemTypePlural,
	itemTypeSearchTexts,
	itemTypeStaffName,
	storedItemType,
} from "./item-type-names";

describe("item type names (#846)", () => {
	test("the seven renamed types show their new names", () => {
		expect(itemTypeName("Battle Call")).toBe("Battle Cry");
		expect(itemTypeName("Medic Cry")).toBe("Medic Call");
		expect(itemTypeName("Dispenser Theme")).toBe("Dispenser Music");
		expect(itemTypeName("Chat Dye")).toBe("Chat Paint");
		expect(itemTypeName("Name Dye")).toBe("Name Paint");
		expect(itemTypeName("Ubercharge Reaction")).toBe("Ubercharge Music");
		expect(itemTypeName("Taunt Reaction")).toBe("Taunt Music");
	});

	test("a Player Title shows as a Title, a Hud Title keeps its name", () => {
		expect(itemTypeName("Player Title")).toBe("Title");
		expect(itemTypePlural("Player Title", "Player Titles")).toBe("Titles");
		expect(storedItemType("title")).toBe("Player Title");
		expect(itemTypeName("Hud Title")).toBe("Hud Title");
	});

	test("a tool or Paint Can is a Consumable, never a type of its own (#1829)", () => {
		expect(itemTypeName("Strangifier")).toBe("Consumable: Tool");
		expect(itemTypeName("Naming Tag")).toBe("Consumable: Tool");
		expect(itemTypeName("Paint Can")).toBe("Consumable: Paint Can");
		expect(itemTypeName("Consumable")).toBe("Consumable");
		expect(itemTypeName("Name Tag")).toBe("Name Tag");
		// Staff pick the stored type, so they see which one it is.
		expect(itemTypeStaffName("Strangifier")).toBe("Consumable: Strangifier");
		expect(itemTypeStaffName("Battle Call")).toBe("Battle Cry");
	});

	test("other types keep their name", () => {
		expect(itemTypeName("Death Cry")).toBe("Death Cry");
		expect(itemTypeName("Charge Reaction")).toBe("Charge Reaction");
		expect(itemTypeName("")).toBe("");
	});

	test("every renamed type has a plural", () => {
		expect(Object.keys(ITEM_TYPE_PLURALS).sort()).toEqual(
			Object.keys(ITEM_TYPE_NAMES).sort()
		);
		expect(itemTypePlural("Medic Cry", "Medic Cries")).toBe("Medic Calls");
		expect(itemTypePlural("Trail", "Trails")).toBe("Trails");
	});

	test("filters accept the new name and keep the stored one", () => {
		expect(storedItemType("Battle Cry")).toBe("Battle Call");
		expect(storedItemType("chat paint")).toBe("Chat Dye");
		expect(storedItemType("Battle Call")).toBe("Battle Call");
		expect(storedItemType("Any")).toBe("Any");
	});

	test("a search with a new name also tries the stored name", () => {
		expect(itemTypeSearchTexts("battle cry: trager")).toEqual([
			"battle cry: trager",
			"Battle Call: trager",
		]);
		expect(itemTypeSearchTexts("Trager")).toEqual(["Trager"]);
	});

	test("a search with an old name also tries the new name", () => {
		expect(itemTypeSearchTexts("battle call: trager")).toEqual([
			"battle call: trager",
			"Battle Cry: trager",
		]);
		expect(itemTypeSearchTexts("Medic Cry")).toEqual([
			"Medic Cry",
			"Medic Call",
		]);
	});
});
