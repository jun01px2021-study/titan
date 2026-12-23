"use client";

import { plainText } from "@hype/contracts/colour-codes";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import { useAddToCart, useAttemptKeys, useInvalidateCommerce } from "./hooks";
import { changedPrice, withNewPrice } from "./price-changed";
import type { PurchaseResult, ShopItemDetail } from "./types";
import { toastError } from "./use-api-error";

/** Says that an item was bought, where no card turns over for it. */
export function toastBought(res: PurchaseResult) {
	const [bought] = res.items;
	toast.success(
		`Purchased ${bought?.quality ?? ""} ${plainText(bought?.name ?? "item")}`,
		{ description: "It is now in your inventory." }
	);
}

/**
 * One shop item and buying it, for every place that shows its card: the
 * shop's window (item-dialog.tsx) and a picker's own (item-view.tsx).
 * `onBought` runs once the purchase went through, with the item as shown.
 */
export function useItemPurchase(
	itemId: string | null,
	onBought: (res: PurchaseResult, item: ShopItemDetail | undefined) => void
) {
	const { data: me } = useMe();
	const queryClient = useQueryClient();
	const attempts = useAttemptKeys();
	const invalidate = useInvalidateCommerce();
	const addToCart = useAddToCart();
	const {
		data: item,
		isError,
		isPending,
		refetch,
	} = useQuery({
		enabled: Boolean(itemId),
		queryFn: () =>
			api.get<ShopItemDetail>(`/api/commerce/shop/items/${itemId}`),
		queryKey: ["commerce", "item", itemId],
	});
	const buy = useMutation({
		mutationFn: () =>
			api.post<PurchaseResult>(
				"/api/commerce/shop/buy",
				// The card may be open by legacy id (a site look's link).
				{ expectedPrice: item?.salePrice, itemId: item?.id ?? itemId },
				{ idempotencyKey: attempts.keyFor(`buy:${itemId}`, item?.salePrice) }
			),
		onError: (e) => {
			// A final answer (IDEMPOTENT_REPLAY_UNAVAILABLE, INSUFFICIENT_FUNDS…)
			// retires the key: the next "Buy now" of this item is a new
			// purchase, not a replay that fails until the page reloads.
			// Balances are refetched by the global MutationCache handler.
			const settled = attempts.settle(`buy:${itemId}`, e);
			const price = changedPrice(e);
			if (price !== null) {
				// Show the price of the refusal itself: a refetch could still
				// get the old one from the browser's 30 s copy.
				queryClient.setQueryData<ShopItemDetail>(
					["commerce", "item", itemId],
					(old) => old && withNewPrice(old, price)
				);
			} else if (settled) {
				invalidate().catch(() => undefined);
			}
			toastError(e);
		},
		onSuccess: (res) => {
			attempts.done(`buy:${itemId}`);
			onBought(res, item);
			invalidate();
		},
	});
	return {
		addPending: addToCart.isPending,
		buyPending: buy.isPending,
		credits: me?.balances.credits ?? 0,
		isError,
		isPending,
		item,
		onAdd: () => {
			if (item) {
				addToCart.mutate(item.id);
			}
		},
		onBuy: () => buy.mutate(),
		refetch,
		signedIn: Boolean(me),
	};
}

export type ItemPurchase = ReturnType<typeof useItemPurchase>;
