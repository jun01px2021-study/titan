"use client";

import type { CartChangesResult } from "@hype/contracts/commerce";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import { createCartSaver } from "./cart-saver";
import { CART_KEY } from "./hooks";
import type { Cart } from "./types";
import { limitWait, toastError } from "./use-api-error";

/**
 * Change how many of an item the cart holds: on screen at once, saved behind
 * it (#1533) with one request for the last number (#1823) of every changed
 * line (#2123). Every answer carries the whole cart, so lines and prices are
 * the server's once saved.
 * Hold the checkout while `drafts` has any.
 */
export function useChangeCart(onSaved: () => void) {
	const client = useQueryClient();
	const saved = useRef(onSaved);
	useEffect(() => {
		saved.current = onSaved;
	});
	const [saver] = useState(() =>
		createCartSaver({
			failed: (error) => {
				toastError(error, "Your cart was not changed");
				client.invalidateQueries({ queryKey: CART_KEY }).catch(() => undefined);
			},
			retryAfter: limitWait,
			save: async (changes) => {
				const { cart, refused } = await api.put<
					Pick<CartChangesResult, "refused"> & { cart: Cart }
				>(
					"/api/commerce/cart/items",
					{ changes },
					// It still arrives when the page closes right after it.
					{ keepalive: true }
				);
				// A cart read that started before this save is older than it.
				await client.cancelQueries({ queryKey: CART_KEY });
				client.setQueryData<Cart>(CART_KEY, cart);
				for (const message of new Set(refused.map((line) => line.message))) {
					toast.error(message);
				}
				saved.current();
			},
		})
	);
	useEffect(() => {
		window.addEventListener("pagehide", saver.flush);
		return () => {
			window.removeEventListener("pagehide", saver.flush);
			saver.flush();
		};
	}, [saver]);
	const view = useSyncExternalStore(saver.subscribe, saver.view, saver.view);
	return { ...view, change: saver.change };
}
