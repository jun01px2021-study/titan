// The cart's quantity buttons (#1533): the numbers move on the tap and the
// save follows (./use-change-cart).
import type { Cart } from "./types";

/** What the server lets a cart hold (`MAX_CART_UNITS` in apps/server). */
export const CART_LIMIT = 100;

export type CartOp = "inc" | "dec" | "remove";

export interface CartChange {
	itemId: string;
	op: CartOp;
}

const STEP: Record<CartOp, number> = {
	dec: -1,
	inc: 1,
	remove: Number.NEGATIVE_INFINITY,
};

/** The cart after one press, before the server has answered. */
export function changedCart(cart: Cart, { itemId, op }: CartChange): Cart {
	const lines = cart.lines
		.map((line) => {
			if (line.item.id !== itemId) {
				return line;
			}
			const quantity = Math.max(0, line.quantity + STEP[op]);
			return { ...line, lineTotal: line.unitPrice * quantity, quantity };
		})
		.filter((line) => line.quantity > 0);
	return {
		count: lines.reduce((sum, line) => sum + line.quantity, 0),
		lines,
		total: lines.reduce((sum, line) => sum + line.lineTotal, 0),
	};
}
