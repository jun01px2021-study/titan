"use client";

import type { CartVoucherSet } from "@hype/contracts/vouchers";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import { CART_KEY } from "./hooks";
import type { Cart } from "./types";
import { toastError } from "./use-api-error";

/** The vouchers I can use (`GET /api/commerce/vouchers`). */
export const VOUCHERS_KEY = ["commerce", "vouchers"] as const;

export type SetVoucher = (body: CartVoucherSet, onDone?: () => void) => void;

/** Put a voucher in the cart or take it out; the answer is the whole cart. */
export function useSetVoucher() {
	const client = useQueryClient();
	const { isPending, mutate } = useMutation({
		mutationFn: (body: CartVoucherSet) =>
			api.put<Cart>("/api/commerce/cart/voucher", body),
		onError: (error) => toastError(error),
		onSettled: () => {
			// An amount may have been saved meanwhile: read the cart again.
			client.invalidateQueries({ queryKey: CART_KEY });
			client.invalidateQueries({ queryKey: VOUCHERS_KEY });
		},
		onSuccess: async (cart) => {
			await client.cancelQueries({ queryKey: CART_KEY });
			client.setQueryData<Cart>(CART_KEY, cart);
			toast.success(
				cart.voucher
					? `${cart.voucher.name} is in your cart`
					: "Voucher removed"
			);
		},
	});
	const set: SetVoucher = (body, onDone) => mutate(body, { onSuccess: onDone });
	return { isPending, set };
}
