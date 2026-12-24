import { describe, expect, test } from "bun:test";

import {
	mostDurability,
	REPAIR_OUTCOMES,
	reinforcedDurability,
	repairChances,
	repairedDurability,
	weaponKitKind,
} from "./weapon-kits";

const chancesOf = (rarity: string) =>
	Object.fromEntries(
		repairChances(rarity).map(({ chance, outcome }) => [outcome, chance])
	);

describe("the chances of a repair", () => {
	test("are the ones of #1658", () => {
		const normal = { failed: 15, masterwork: 10, poor: 20, success: 55 };
		for (const rarity of ["Common", "Uncommon", "Rare", "Epic", "Legendary"]) {
			expect(chancesOf(rarity)).toEqual(normal);
		}
		expect(chancesOf("Mythic")).toEqual({ ...normal, failed: 25, success: 45 });
		expect(chancesOf("Exotic")).toEqual({ ...normal, failed: 35, success: 35 });
	});

	test("always add up to 100", () => {
		for (const rarity of ["Common", "Mythic", "Exotic"]) {
			const sum = repairChances(rarity).reduce(
				(all, one) => all + one.chance,
				0
			);
			expect(sum).toBe(100);
		}
	});
});

describe("the durability after a repair", () => {
	test("gets a part of the full durability back, at most full", () => {
		expect(repairedDurability(100, 400, "success")).toBe(300);
		expect(repairedDurability(100, 400, "poor")).toBe(180);
		expect(repairedDurability(1, 900, "masterwork")).toBe(900);
		expect(repairedDurability(800, 900, "success")).toBe(900);
	});

	test("never goes down", () => {
		for (const outcome of REPAIR_OUTCOMES) {
			expect(repairedDurability(390, 400, outcome)).toBeGreaterThanOrEqual(390);
		}
		expect(repairedDurability(123, 400, "failed")).toBe(123);
		// A reinforced weapon keeps its extra.
		expect(repairedDurability(600, 400, "masterwork")).toBe(600);
	});
});

describe("the durability of a reinforced weapon (#1844)", () => {
	test("gets half of the full durability more, up to 200%", () => {
		expect(reinforcedDurability(400, 400)).toBe(600);
		expect(reinforcedDurability(600, 400)).toBe(800);
		expect(reinforcedDurability(1000, 900)).toBe(1450);
		expect(mostDurability(900)).toBe(1800);
	});

	test("a kit does nothing for a worn weapon or past the limit", () => {
		expect(reinforcedDurability(399, 400)).toBeNull();
		expect(reinforcedDurability(601, 400)).toBeNull();
		expect(reinforcedDurability(800, 400)).toBeNull();
	});
});

test("only a kit's own type is a kit", () => {
	expect(weaponKitKind("Weapon Repair Kit")).toBe("repair");
	expect(weaponKitKind("Weapon Reinforcement Kit")).toBe("reinforce");
	expect(weaponKitKind("Consumable")).toBeNull();
	expect(weaponKitKind(null)).toBeNull();
});
