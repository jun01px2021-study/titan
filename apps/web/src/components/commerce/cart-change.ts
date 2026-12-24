// The cart's amounts (#1533, #1823): the numbers move on the page at once and
// the save follows (./use-change-cart).
import { MAX_CART_ITEMS } from "@hype/contracts/commerce";
import { voucherDiscount } from "@hype/contracts/voucher-discount";
import type { CartVoucher } from "@hype/contracts/vouchers";

import type { Cart, CartLine } from "./types";

/** What the server lets a cart hold. */
export const CART_LIMIT = MAX_CART_ITEMS;

/** How many of an item the cart should hold; 0 takes it out. */
export interface CartChange {
	itemId: string;
	quantity: number;
}

/** What the voucher takes off these lines; one that stopped working, nothing. */
function changedVoucher(
	voucher: CartVoucher,
	lines: readonly CartLine[]
): CartVoucher {
	if (voucher.problem !== null && voucher.problem !== "no-match") {
		return voucher;
	}
	const discount = voucherDiscount(
		{ ...voucher, itemIds: voucher.items.map(({ id }) => id) },
		lines.map(({ item, quantity, unitPrice }) => ({
			itemId: item.id,
			price: unitPrice,
			quantity,
		}))
	);
	return { ...voucher, discount, problem: discount > 0 ? null : "no-match" };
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
	const voucher = cart.voucher && changedVoucher(cart.voucher, lines);
	const full = lines.reduce((sum, line) => sum + line.lineTotal, 0);
	return {
		count: lines.reduce((sum, line) => sum + line.quantity, 0),
		// One whose sale ended can only be taken out (#312).
		ended: cart.ended?.filter(({ item }) => quantity > 0 || item.id !== itemId),
		lines,
		total: voucher ? full - voucher.discount : full,
		...(voucher ? { voucher } : {}),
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

/**
 * The most of an item, up to `limit`, that `credits` pay for next to the rest
 * of the cart, with the voucher taken off.
 */
export function mostInCart(
	cart: Cart,
	itemId: string,
	credits: number,
	limit: number
): number {
	let most = 0;
	let over = limit + 1;
	while (over - most > 1) {
		const quantity = Math.floor((most + over) / 2);
		if (changedCart(cart, { itemId, quantity }).total <= credits) {
			most = quantity;
		} else {
			over = quantity;
		}
	}
	return most;
}
