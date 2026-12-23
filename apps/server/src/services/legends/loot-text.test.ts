// How legend loot reads in chat, notifications and on the site (#1717):
// credits as "$1.84", also for rows stored before with the word. No database.
import { describe, expect, test } from "bun:test";

import { dropsText } from "./loot-grant";
import { bestFirst, currencyName, dropView } from "./loot-items";

describe("legend loot text", () => {
	test("credits are a dollar amount, gems keep their word", () => {
		expect(currencyName("credits", 184)).toBe("$1.84");
		expect(currencyName("credits", 200)).toBe("$2.00");
		expect(currencyName("gems", 45)).toBe("45 gems");
	});

	test("a row from before reads the same way", () => {
		const old = { amount: 184, kind: "credits", name: "1.84 credits" };
		expect(dropView(old).name).toBe("$1.84");
		expect(dropView(old).amount).toBe(1.84);
		expect(
			dropsText([
				old,
				{ amount: 45, kind: "gems", name: "45 gems" },
				{ amount: null, kind: "crate", name: "Rare Crate" },
			])
		).toBe("$1.84, 45 gems, Rare Crate");
	});

	test("a chest says its rarity, once", () => {
		const chest = { amount: null, kind: "crate", name: "Chest" };
		expect(dropsText([{ ...chest, quality: "Epic" }])).toBe("Epic Chest");
		const named = { ...chest, name: "Epic Chest", quality: "Epic" };
		expect(dropsText([named])).toBe("Epic Chest");
	});

	test("the best reward comes first", () => {
		const drop = (
			kind: "card" | "credits" | "crate" | "gems" | "item",
			name: string,
			quality: string | null = null,
			amount: number | null = null
		) => ({ amount, inventoryId: null, itemId: null, kind, name, quality });
		const names = bestFirst([
			drop("gems", "gems", null, 40),
			drop("item", "rare", "Rare"),
			drop("credits", "$500", null, 50_000),
			drop("item", "epic", "Epic"),
			drop("crate", "legendary", "Legendary"),
		]).map((d) => d.name);
		expect(names).toEqual(["$500", "legendary", "epic", "rare", "gems"]);
	});
});
