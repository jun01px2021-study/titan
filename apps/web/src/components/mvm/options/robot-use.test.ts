/// <reference types="bun" />

// The search puts first what works on the weapon being changed (#1618).
import { describe, expect, test } from "bun:test";
import { ATTRIBUTES } from "@hype/contracts/mvm/catalog/attributes";
import { TF_CLASSES } from "@hype/contracts/tf2-creations/common";

import { robotUse, weaponUse } from "./robot-use";

const SLOTS = [
	"building",
	"melee",
	"pda",
	"pda2",
	"primary",
	"secondary",
] as const;

describe("what a weapon is", () => {
	test("names it in words the attribute list uses", () => {
		const known = new Set(ATTRIBUTES.flatMap((info) => info.for));
		const words = TF_CLASSES.flatMap((cls) =>
			SLOTS.flatMap((slot) => weaponUse(cls, slot))
		);
		expect(words.filter((word) => !known.has(word))).toEqual([]);
	});

	test("is part of what its class carries", () => {
		for (const cls of TF_CLASSES) {
			const carried = robotUse(cls);
			const strange = SLOTS.flatMap((slot) => weaponUse(cls, slot)).filter(
				(word) => !carried.includes(word)
			);
			expect(strange).toEqual([]);
		}
	});

	test("tells the slots of a class apart", () => {
		expect(weaponUse("soldier", "primary")).toContain("rocket");
		expect(weaponUse("soldier", "secondary")).not.toContain("rocket");
	});

	test("is nothing for a hat, or while the item or class is not known", () => {
		expect(weaponUse("soldier", "cosmetic")).toEqual([]);
		expect(weaponUse("soldier", null)).toEqual([]);
		expect(weaponUse(null, "primary")).toEqual([]);
	});
});
