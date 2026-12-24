import { describe, expect, test } from "bun:test";

import { copyKey } from "./copy-key";
import { canBeShiny, SHINY_ODDS_TEXT, shinyName } from "./shiny";

describe("shiny copies (#313)", () => {
	test("what is worn or shown can be Shiny", () => {
		for (const type of ["Name Tag", "Player Title", "Trail", "Weapon"]) {
			expect(canBeShiny(type)).toBe(true);
		}
	});

	test("what is used up or only counted never is", () => {
		for (const type of [
			"Consumable",
			"Paint Can",
			"Strangifier",
			"Pet Food",
			"Pet Egg",
			"Chest",
			"Miscellaneous",
			"Event Coin",
			"Chemistry Set",
			"Trash",
			"",
			null,
			undefined,
		]) {
			expect(canBeShiny(type)).toBe(false);
		}
	});

	test("the name says it first", () => {
		expect(shinyName(true, "Unusual Champion")).toBe("Shiny Unusual Champion");
		expect(shinyName(false, "Champion")).toBe("Champion");
		expect(shinyName(undefined, "Champion")).toBe("Champion");
		expect(SHINY_ODDS_TEXT).toBe("1 in 500");
	});

	test("a Shiny copy never shares a tile with a plain one", () => {
		expect(copyKey({ level: 5, shiny: true })).not.toBe(copyKey({ level: 5 }));
		expect(copyKey({ level: 5, shiny: false })).toBe(copyKey({ level: 5 }));
	});
});
