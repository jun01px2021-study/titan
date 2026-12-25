// Auto craft (#1223): how many sets the cards make, the batch size and the
// rewards added up by item. The transaction itself runs craftSet's steps.
import { describe, expect, test } from "bun:test";
import type { CraftReward, ItemDef } from "@hype/contracts/inventory";

import { affordableUnits, batchCount, batchTake } from "../core/batch-action";
import { addUpRewards, batchCap, setsPossible } from "./craft-batch";

const item = (itemId: string) => ({ itemId, name: itemId }) as ItemDef;
const reward = (itemId: string, quantity: number, slot: number) =>
	({ item: item(itemId), quantity, slot }) as CraftReward;

describe("setsPossible", () => {
	const cards = [{ _id: "a" }, { _id: "b" }, { _id: "c" }];

	test("the fewest copies of any card", () => {
		const counts = new Map([
			["a", 5],
			["b", 2],
			["c", 9],
		]);
		expect(setsPossible(cards, counts)).toBe(2);
	});

	test("0 when a card is missing or the set has no cards", () => {
		expect(setsPossible(cards, new Map([["a", 3]]))).toBe(0);
		expect(setsPossible([], new Map())).toBe(0);
	});
});

describe("batch size", () => {
	const fail = () => new Error("bad");

	test("1 to max, whole numbers only", () => {
		expect(batchCount(1, 20, fail)).toBe(1);
		expect(batchCount(20, 20, fail)).toBe(20);
		expect(() => batchCount(0, 20, fail)).toThrow("bad");
		expect(() => batchCount(21, 20, fail)).toThrow("bad");
		expect(() => batchCount(2.5, 20, fail)).toThrow("bad");
	});

	test("capped by what is left, and says why", () => {
		expect(batchTake(20, { available: 3 })).toEqual({
			short: "supply",
			take: 3,
		});
		expect(batchTake(5, { available: 30 })).toEqual({ short: null, take: 5 });
		expect(batchTake(5, { affordable: 2, available: 9 })).toEqual({
			short: "balance",
			take: 2,
		});
	});

	test("sets with a big crate make a smaller batch", () => {
		expect([7, 9, 12, 15, 63].map(batchCap)).toEqual([20, 20, 16, 14, 4]);
	});

	test("affordable units", () => {
		expect(affordableUnits(250, 100)).toBe(2);
		expect(affordableUnits(-5, 100)).toBe(0);
		expect(affordableUnits(0, 0)).toBe(Number.POSITIVE_INFINITY);
	});
});

describe("addUpRewards", () => {
	test("adds up by item, rarest roll slot first", () => {
		const made = addUpRewards([
			[reward("hat", 2, 1), reward("gun", 1, 10)],
			[reward("hat", 3, 2), reward("paint", 1, 7)],
		]);
		expect(made.map((m) => [m.item.itemId, m.quantity])).toEqual([
			["gun", 1],
			["paint", 1],
			["hat", 5],
		]);
	});

	test("one copy keeps its own fields, several are the item alone", () => {
		const copy = { ...item("hat"), level: 7, serial: 12 };
		const crate: CraftReward[] = [{ item: copy, quantity: 1, slot: 1 }];
		expect(addUpRewards([crate])).toEqual([{ item: copy, quantity: 1 }]);
		expect(addUpRewards([crate, crate])).toEqual([
			{ item: item("hat"), quantity: 2 },
		]);
	});

	test("no crates, no rewards", () => {
		expect(addUpRewards([])).toEqual([]);
	});
});
