/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import type {
	OwnPet,
	PetEggStock,
	PetFoodStock,
} from "@hype/contracts/pets/api";
import { PET_FOODS, type PetFoodKey } from "@hype/contracts/pets/care";
import {
	NEWS_TODO_KINDS,
	type News,
	type NewsTodo,
} from "@hype/contracts/whats-new";

import { petMeals, quickPetState, quickTodos, TODO_ORDER } from "./quick-model";

const news = (...lists: NewsTodo[][]): News => ({
	off: [],
	sections: lists.map((todo) => ({
		at: "2026-12-25T00:00:00.000Z",
		claim: true,
		count: 0,
		id: "arcade",
		ids: [],
		todo,
	})),
});
const stock = (key: PetFoodKey, count: number) =>
	({ count, key, ...PET_FOODS[key] }) as PetFoodStock;
const egg = (count: number) => ({ count, id: "egg" }) as PetEggStock;
const pet = { favouriteFood: "bread", food: 10, id: "pet" } as OwnPet;

describe("what waits (#2049)", () => {
	test('every kind of "!" has a place in the order, once', () => {
		expect([...TODO_ORDER].sort()).toEqual([...NEWS_TODO_KINDS].sort());
	});

	test("the most urgent first, one row for each kind", () => {
		const todos = quickTodos(
			news(
				[
					{ id: "gold", kind: "weekly-reward" },
					{ id: "silver", kind: "weekly-reward" },
				],
				[
					{ id: "farm", kind: "farm-water" },
					{ id: "farm", kind: "farm-check-in" },
				],
				[{ id: "1", kind: "trade-offer" }]
			)
		);
		expect(todos).toEqual([
			{ ids: ["1"], kind: "trade-offer" },
			{ ids: ["farm"], kind: "farm-check-in" },
			{ ids: ["farm"], kind: "farm-water" },
			{ ids: ["gold", "silver"], kind: "weekly-reward" },
		]);
	});

	test("the same thing in two sections counts once", () => {
		const one: NewsTodo = { id: "1", kind: "santa-gift" };
		expect(quickTodos(news([one], [one]))).toEqual([
			{ ids: ["1"], kind: "santa-gift" },
		]);
	});

	test("nothing waits, or nothing is in yet: no rows", () => {
		expect(quickTodos(undefined)).toEqual([]);
		expect(quickTodos(news())).toEqual([]);
		expect(quickTodos(news([]))).toEqual([]);
	});
});

describe("your pet (#2049)", () => {
	test("the worn pet, else choose one, else hatch, else nothing", () => {
		const eggs = [egg(2)];
		expect(quickPetState({ eggs, total: 3, worn: pet }, true)).toEqual({
			kind: "worn",
			pet,
		});
		expect(quickPetState({ eggs, total: 3, worn: null }, true).kind).toBe(
			"choose"
		);
		expect(quickPetState({ eggs, total: 0, worn: null }, true).kind).toBe(
			"hatch"
		);
		expect(quickPetState({ eggs: [], total: 0, worn: null }, true).kind).toBe(
			"none"
		);
	});

	test("an egg is a game of chance: a minor is not offered one", () => {
		expect(
			quickPetState({ eggs: [egg(1)], total: 0, worn: null }, false).kind
		).toBe("none");
	});

	test("one tap takes the favourite; the menu has what is left", () => {
		const foods = [stock("steak", 1), stock("bread", 2), stock("banana", 0)];
		const { best, held } = petMeals(pet, foods);
		expect(best?.key).toBe("bread");
		expect(held.map(({ key }) => key)).toEqual(["steak", "bread"]);
	});

	test("a full pet has no food for one tap, and no food is no food", () => {
		expect(
			petMeals({ ...pet, food: 100 }, [stock("bread", 2)]).best
		).toBeNull();
		expect(petMeals(pet, [stock("bread", 0)])).toEqual({
			best: null,
			held: [],
		});
	});
});
