import { describe, expect, test } from "bun:test";

import {
	canFail,
	FAIL_CHANCE_FUNCTIONS,
	failChanceOf,
} from "./item-fail-chance";

const nuke = (failChance?: number | null) => ({
	failChance,
	function: "Item_Nuke",
	type: "Consumable",
});

describe("failChanceOf", () => {
	test("is 0 until staff set it", () => {
		expect(failChanceOf(nuke())).toBe(0);
		expect(failChanceOf(nuke(null))).toBe(0);
		expect(failChanceOf(nuke(0))).toBe(0);
	});

	test("is a whole percentage from 0 to 100", () => {
		expect(failChanceOf(nuke(5))).toBe(5);
		expect(failChanceOf(nuke(5.9))).toBe(5);
		expect(failChanceOf(nuke(-1))).toBe(0);
		expect(failChanceOf(nuke(500))).toBe(100);
		expect(failChanceOf(nuke(Number.NaN))).toBe(0);
	});

	test("is 0 for everything that is not a listed effect", () => {
		for (const fn of [
			"",
			"Chest",
			"Item_BasketOfEggs",
			"Item_ContractBooster",
			"Item_EXPPack500",
			"Item_Gift25",
			"Item_Giftapult",
			"Item_GoldenKey",
			"Item_MvMCashPack",
			"Item_MvMTourTicket",
			"Item_PartyPack",
			"Item_Pinata",
			"Item_QuestAlter",
			"Item_RoyalDelivery",
			"Item_StackOfChests",
		]) {
			const item = { failChance: 100, function: fn, type: "Consumable" };
			expect(canFail(item)).toBe(false);
			expect(failChanceOf(item)).toBe(0);
		}
	});

	test("is 0 for an item that is no consumable", () => {
		expect(failChanceOf({ ...nuke(100), type: "Miscellaneous" })).toBe(0);
		expect(failChanceOf({ failChance: 100 })).toBe(0);
	});
});

test("the list has no function twice", () => {
	expect(new Set(FAIL_CHANCE_FUNCTIONS).size).toBe(
		FAIL_CHANCE_FUNCTIONS.length
	);
});
