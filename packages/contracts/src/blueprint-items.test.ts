import { describe, expect, test } from "bun:test";

import {
	BLUEPRINT_ITEMS,
	blueprintMakes,
	blueprintOfItem,
	STARTER_BLUEPRINT,
} from "./blueprint-items";
import { CRAFT_SLOTS_MAX } from "./blueprints";
import { WEAPON_KITS } from "./weapon-kits";

describe("the blueprint list (#1895)", () => {
	test("every line has an id, an item and a name of its own", () => {
		for (const key of [
			"id",
			"legacyId",
			"name",
			"picture",
			"recipe",
		] as const) {
			const values = BLUEPRINT_ITEMS.map((item) => item[key]);
			expect(new Set<number | string>(values).size).toBe(values.length);
		}
		expect(BLUEPRINT_ITEMS.map((item) => item.id)).toContain(STARTER_BLUEPRINT);
	});

	test("the rarer one drops less often", () => {
		const byRarity = ["Common", "Uncommon", "Rare", "Epic"].map(
			(quality) =>
				BLUEPRINT_ITEMS.find((item) => item.quality === quality)?.weight ?? 0
		);
		expect(byRarity).toEqual([...byRarity].sort((a, b) => b - a));
		expect(byRarity.every((weight) => weight > 0)).toBe(true);
	});

	test("one kit takes its weapons, three kits take those of two", () => {
		for (const { kit, kits, weapons } of BLUEPRINT_ITEMS) {
			const { craftedFrom } = WEAPON_KITS[kit];
			expect(weapons).toBe(kits === 1 ? craftedFrom : craftedFrom * 2);
			// The blueprint itself takes a slot too.
			expect(weapons + 1).toBeLessThanOrEqual(CRAFT_SLOTS_MAX);
		}
	});

	test("says what it makes", () => {
		const made = BLUEPRINT_ITEMS.map(blueprintMakes);
		expect(made).toEqual([
			"a Weapon Repair Kit",
			"a Weapon Reinforcement Kit",
			"3 Weapon Repair Kits",
			"3 Weapon Reinforcement Kits",
		]);
		expect(blueprintOfItem(6102)?.kits).toBe(3);
		expect(blueprintOfItem(null)).toBeUndefined();
	});
});
