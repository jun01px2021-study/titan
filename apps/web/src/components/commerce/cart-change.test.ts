/// <reference types="bun" />
// The cart moves on the tap (#1533).
import { describe, expect, test } from "bun:test";

import { changedCart } from "./cart-change";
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
	test("one more", () => {
		expect(shown(changedCart(CART, { itemId: "a", op: "inc" }))).toEqual({
			count: 4,
			lines: [
				["a", 3, 300],
				["b", 1, 50],
			],
			total: 350,
		});
	});

	test("one less, and the last one takes the line away", () => {
		expect(shown(changedCart(CART, { itemId: "a", op: "dec" })).total).toBe(
			150
		);
		expect(shown(changedCart(CART, { itemId: "b", op: "dec" }))).toEqual({
			count: 2,
			lines: [["a", 2, 200]],
			total: 200,
		});
	});

	test("remove takes every unit", () => {
		expect(shown(changedCart(CART, { itemId: "a", op: "remove" }))).toEqual({
			count: 1,
			lines: [["b", 1, 50]],
			total: 50,
		});
	});

	test("an item that is not in the cart changes nothing", () => {
		expect(shown(changedCart(CART, { itemId: "c", op: "inc" }))).toEqual(
			shown(CART)
		);
	});
});
