/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { addressStep, shopStateOf } from "./shop-address";
import { shopFiltersQuery } from "./shop-filters";

/** The address a state is written as. */
const written = ({ view, window }: ReturnType<typeof shopStateOf>) =>
	shopFiltersQuery(view, window.look, view.kind, view.chosen, {
		favourites: view.favourites,
		item: window.item,
	});

describe("the shop's address", () => {
	test("Back shows all that the address says (#2215)", () => {
		const search = "?category=Consumable&q=tag&order=3&item=42&favourites=1";
		const state = shopStateOf(search);
		expect(state).toMatchObject({
			view: {
				category: "Consumable",
				chosen: true,
				favourites: true,
				order: "3",
				search: "tag",
			},
			window: { item: "42", look: null },
		});
		expect(shopStateOf(written(state))).toEqual(state);
		expect(written(shopStateOf(""))).toBe("");
	});

	test("an item opened here has an entry of its own (#2219)", () => {
		expect(addressStep({ marked: false, open: true, wasOpen: false })).toBe(
			"push"
		);
		// Another rarity in the same window.
		expect(addressStep({ marked: true, open: true, wasOpen: true })).toBe(
			"replace"
		);
		// Its own close button.
		expect(addressStep({ marked: true, open: false, wasOpen: true })).toBe(
			"back"
		);
	});

	test("closing an item a link opened never leaves the shop", () => {
		expect(addressStep({ marked: false, open: true, wasOpen: true })).toBe(
			"replace"
		);
		expect(addressStep({ marked: false, open: false, wasOpen: true })).toBe(
			"replace"
		);
	});
});
