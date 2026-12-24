// The cart's amounts (#1533, #1823): the numbers move on the page at once and
// the save follows (./use-change-cart).
import { MAX_CART_ITEMS } from "@hype/contracts/commerce";

import type { Cart } from "./types";

/** What the server lets a cart hold. */
export const CART_LIMIT = MAX_CART_ITEMS;

/** How many of an item the cart should hold; 0 takes it out. */
export interface CartChange {
	itemId: string;
	quantity: number;
}

/** The cart with one line's new amount, before the server has answered. */
export function changedCart(
	cart: Cart,
	{ itemId, quantity }: CartChange
): Cart {
	const lines = cart.lines
		.map((line) =>
			line.item.id === itemId
				? { ...line, lineTotal: line.unitPrice * quantity, quantity }
				: line
		)
		.filter((line) => line.quantity > 0);
	return {
		count: lines.reduce((sum, line) => sum + line.quantity, 0),
		// One whose sale ended can only be taken out (#312).
		ended: cart.ended?.filter(({ item }) => quantity > 0 || item.id !== itemId),
		lines,
		total: lines.reduce((sum, line) => sum + line.lineTotal, 0),
	};
}

/** The cart with every amount that is still on its way to the server. */
export function cartWithDrafts(
	cart: Cart | undefined,
	drafts: ReadonlyMap<string, number>
): Cart | undefined {
	let shown = cart;
	for (const [itemId, quantity] of drafts) {
		shown = shown && changedCart(shown, { itemId, quantity });
	}
	return shown;
}
