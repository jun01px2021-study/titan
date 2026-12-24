/// <reference types="bun" />
// The cart moves on the tap (#1533) and takes any amount at once (#1823).
import { describe, expect, test } from "bun:test";

import { cartWithDrafts, changedCart } from "./cart-change";
import type { Cart, CartLine } from "./types";

const line = (id: string, quantity: number, unitPrice: number) =>
	({
		item: { id },
		lineTotal: unitPrice * quantity,
		quantity,
		unitPrice,
	}) as CartLine;
const CART: Cart = {
	count: 3,
	lines: [line("a", 2, 100), line("b", 1, 50)],
	total: 250,
};
const shown = (cart: Cart) => ({
	count: cart.count,
	lines: cart.lines.map((l) => [l.item.id, l.quantity, l.lineTotal]),
	total: cart.total,
});

describe("changedCart", () => {
	test("a line takes its new amount", () => {
		expect(shown(changedCart(CART, { itemId: "a", quantity: 60 }))).toEqual({
			count: 61,
			lines: [
				["a", 60, 6000],
				["b", 1, 50],
			],
			total: 6050,
		});
	});

	test("none of it takes the line away", () => {
		expect(shown(changedCart(CART, { itemId: "a", quantity: 0 }))).toEqual({
			count: 1,
			lines: [["b", 1, 50]],
			total: 50,
		});
	});

	test("an item that is not in the cart changes nothing", () => {
		expect(shown(changedCart(CART, { itemId: "c", quantity: 4 }))).toEqual(
			shown(CART)
		);
	});

	test("an item whose sale ended stays listed until it is taken out", () => {
		const { item } = line("old", 1, 100);
		const cart: Cart = { ...CART, ended: [{ item, quantity: 2 }] };
		const more = changedCart(cart, { itemId: "a", quantity: 60 });
		expect(more.ended).toEqual([{ item, quantity: 2 }]);
		const without = changedCart(cart, { itemId: "old", quantity: 0 });
		expect(without.ended).toEqual([]);
		// It was never part of the total.
		expect(shown(without)).toEqual(shown(CART));
	});
});

describe("cartWithDrafts", () => {
	test("shows every amount that is not saved yet", () => {
		const drafts = new Map([
			["a", 5],
			["b", 0],
		]);
		const cart = cartWithDrafts(CART, drafts);
		expect(cart && shown(cart)).toEqual({
			count: 5,
			lines: [["a", 5, 500]],
			total: 500,
		});
		expect(cartWithDrafts(undefined, drafts)).toBeUndefined();
	});
});
