"use client";

import { useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api-client";
import { instantView, useInstantSave } from "@/lib/instant-save";

import { type CartChange, changedCart } from "./cart-change";
import { CART_KEY } from "./hooks";
import type { Cart } from "./types";

function saveChange({ itemId, op }: CartChange) {
	if (op === "inc") {
		return api.post<{ cart: Cart }>("/api/commerce/cart/items", { itemId });
	}
	if (op === "dec") {
		return api.post<{ cart: Cart }>(
			`/api/commerce/cart/items/${itemId}/decrement`
		);
	}
	return api.delete<{ cart: Cart }>(`/api/commerce/cart/items/${itemId}`);
}

const VIEWS = [
	instantView<Cart, CartChange, { cart: Cart }>({
		queryKey: CART_KEY,
		saved: (_cart, _change, result) => result.cart,
		show: changedCart,
	}),
];

/**
 * Change a cart line: on screen at once, saved behind it (#1533). Every answer
 * carries the whole cart, so lines and prices are the server's once saved.
 * Hold the checkout while `isPending`.
 */
export function useChangeCart(onSaved: () => void) {
	const client = useQueryClient();
	return useInstantSave({
		failed: () => "Your cart was not changed",
		onSaved,
		refresh: () => client.invalidateQueries({ queryKey: CART_KEY }),
		save: saveChange,
		scope: ["cart"],
		views: VIEWS,
	});
}
