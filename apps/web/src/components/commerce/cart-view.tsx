"use client";

import { plainText, shownName } from "@hype/contracts/colour-codes";
import { Button } from "@hype/ui/components/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { Separator } from "@hype/ui/components/separator";
import { useMutation } from "@tanstack/react-query";
import { MinusIcon, PlusIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { CurrencyText } from "@/components/core/currency-amount";
import { usePurchaseMoment } from "@/components/core/micro/purchase-moment";
import { Credits } from "@/components/core/num";
import {
	EquipBought,
	type EquipItem,
} from "@/components/inventory/equip-button";
import { ItemTile } from "@/components/items/item-tile";
import { OffFeedSwitch } from "@/components/items/off-feed-switch";
import { ColouredText } from "@/components/name-tags/coloured-text";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { QueryView } from "@/components/site/query-state";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { countLabel, formatCredits } from "@/lib/format";
import { toast } from "@/lib/toast";

import { CART_LIMIT, type CartOp } from "./cart-change";
import { SAMPLE_CART } from "./commerce-sample";
import { toEquipItem } from "./equip-item";
import {
	cartAttempt,
	useAttemptKeys,
	useCart,
	useInvalidateCommerce,
} from "./hooks";
import { QualityTag } from "./item-visuals";
import { RecipientPicker } from "./recipient-picker";
import { PictureOrBlock } from "./sample-art";
import type { CartLine, PurchaseResult, Recipient } from "./types";
import { toastError } from "./use-api-error";
import { useChangeCart } from "./use-change-cart";

/** cart.php + load_user_cart.php + increment/decrement/remove/checkout_cart.php. */
export function CartView() {
	const { data: me } = useMe();
	const { data: cart, error, isPending, refetch } = useCart();
	const invalidate = useInvalidateCommerce();
	const [recipient, setRecipient] = useState<Recipient | null>(null);
	const [offFeed, setOffFeed] = useState(false);
	// Only a gift to another player can be kept off the drops feed (#1061).
	const toFriend = recipient !== null && recipient.id !== me?.user.id;
	const keepOff = toFriend && offFeed;
	const attempts = useAttemptKeys();
	const [result, setResult] = useState<PurchaseResult | null>(null);
	const [bought, setBought] = useState<EquipItem[]>([]);
	const moment = usePurchaseMoment();
	const checkoutButton = useRef<HTMLElement | null>(null);

	const change = useChangeCart(() => attempts.done("cart"));

	// One attempt = this recipient, the feed switch *and* these cart lines:
	// the request body names no items (`{ expectedTotal, offFeed,
	// recipientId }`), so a key kept across cart changes would replay an older checkout of different items
	// and report it as this one's success.
	const checkoutAttempt = {
		...cartAttempt(recipient?.id ?? null, cart),
		offFeed: keepOff,
	};
	const checkout = useMutation({
		meta: { refreshed: true },
		mutationFn: () =>
			api.post<PurchaseResult>(
				"/api/commerce/cart/checkout",
				{
					expectedTotal: cart?.total,
					offFeed: keepOff,
					recipientId: recipient?.id ?? null,
				},
				{ idempotencyKey: attempts.keyFor("cart", checkoutAttempt) }
			),
		onError: (e) => {
			attempts.settle("cart", e);
			toastError(e);
			// Whatever happened (lost ack, sold out, prices changed), show
			// the server's cart and balance instead of the stale ones.
			invalidate();
		},
		onSuccess: (res) => {
			const only = res.items.length === 1 ? res.items[0] : undefined;
			const what = only ? plainText(only.name) : `${res.items.length} items`;
			moment.celebrate({
				// A haul of three or more is a big buy.
				big: res.items.length >= 3,
				from: checkoutButton.current,
				label: res.recipient
					? `Sent ${what} to ${res.recipient.name}`
					: `Bought: ${what}`,
				stamp: res.recipient ? "Sent" : "Purchased",
			});
			setResult(res);
			// The cart is empty after this: keep its items to equip them.
			setBought(
				res.recipient ? [] : (cart?.lines ?? []).map((l) => toEquipItem(l.item))
			);
			attempts.done("cart");
			toast.success(
				res.recipient
					? `Gift sent to ${res.recipient.name}!`
					: "Purchase complete. Items are in your inventory."
			);
			invalidate();
		},
	});

	if (result) {
		return (
			<PageContainer className="max-w-2xl">
				{moment.layer}
				<Empty className="border">
					<EmptyHeader>
						<EmptyTitle>
							{result.recipient ? "Gift sent" : "Thank you for your purchase"}
						</EmptyTitle>
						<EmptyDescription>
							<CurrencyText>
								{result.recipient
									? `${result.recipient.name} received ${countLabel(result.items.length, "item")} worth ${formatCredits(result.total, { unit: true })}.`
									: `${countLabel(result.items.length, "item")} for ${formatCredits(result.total, { unit: true })} ${result.items.length === 1 ? "was" : "were"} added to your inventory.`}
							</CurrencyText>
						</EmptyDescription>
					</EmptyHeader>
					<EmptyContent className="flex-row flex-wrap justify-center gap-2">
						<EquipBought items={bought} />
						<Button
							nativeButton={false}
							render={<Link href="/inventory" />}
							variant={result.recipient ? "default" : "outline"}
						>
							View inventory
						</Button>
						<Button
							nativeButton={false}
							render={<Link href="/shop" />}
							variant="outline"
						>
							Continue shopping
						</Button>
					</EmptyContent>
				</Empty>
			</PageContainer>
		);
	}

	const credits = me?.balances.credits ?? 0;

	return (
		<PageContainer>
			{moment.layer}
			<PageHeader
				description="Review your items, send them as a gift or check out."
				title={`Cart (${cart?.count ?? 0})`}
			/>
			<QueryView
				data={cart}
				empty={
					<Empty className="border border-dashed">
						<EmptyHeader>
							<EmptyTitle>Your shopping cart is empty</EmptyTitle>
							<EmptyDescription>
								Find something you like in the shop.
							</EmptyDescription>
						</EmptyHeader>
						<EmptyContent>
							<Button nativeButton={false} render={<Link href="/shop" />}>
								Continue shopping
							</Button>
						</EmptyContent>
					</Empty>
				}
				error={error}
				errorTitle="Couldn't load your cart"
				isEmpty={(shown) => shown.lines.length === 0}
				label="Loading your cart"
				loading={isPending}
				onRetry={() => refetch()}
				sample={SAMPLE_CART}
			>
				{(shown) => (
					<div className="grid gap-4 lg:grid-cols-[1fr_320px]">
						<div className="divide-y rounded-lg bg-tint">
							{shown.lines.map((line) => (
								<CartLineRow
									full={shown.count >= CART_LIMIT}
									key={line.item.id}
									line={line}
									onChange={(op) => change.mutate({ itemId: line.item.id, op })}
								/>
							))}
						</div>
						<Card className="h-fit" size="sm">
							<CardHeader>
								<CardTitle>Checkout</CardTitle>
								<CardDescription>
									Optionally send the whole cart to another player.
								</CardDescription>
							</CardHeader>
							<CardContent className="space-y-3">
								<div className="space-y-1.5">
									<p className="font-medium text-xs">Gift to (optional)</p>
									<RecipientPicker onChange={setRecipient} value={recipient} />
								</div>
								{toFriend ? (
									<OffFeedSwitch
										checked={offFeed}
										onCheckedChange={setOffFeed}
									/>
								) : null}
								<Separator />
								<div className="flex justify-between text-sm">
									<span className="text-muted-foreground">Items</span>
									<span className="tabular-nums">{shown.count}</span>
								</div>
								{shown.count >= CART_LIMIT ? (
									<p className="text-muted-foreground text-xs">
										Your cart is full: it holds at most {CART_LIMIT} items.
									</p>
								) : null}
								<div className="flex justify-between text-sm">
									<span className="text-muted-foreground">Your credits</span>
									<span className="inline-flex items-center gap-1 tabular-nums">
										<Credits cents={credits} />
									</span>
								</div>
								<div className="flex justify-between font-medium">
									<span>Total</span>
									<span className="inline-flex items-center gap-1 tabular-nums">
										<Credits cents={shown.total} />
									</span>
								</div>
								<Button
									busy={checkout.isPending}
									className="w-full"
									disabled={change.isPending || credits < shown.total}
									onClick={(e) => {
										checkoutButton.current = e.currentTarget;
										checkout.mutate();
									}}
								>
									{credits < shown.total ? (
										"Not enough credits"
									) : (
										<>
											{recipient ? "Send gift" : "Checkout"}
											<span className="inline-flex items-center">
												(<Credits cents={shown.total} />)
											</span>
										</>
									)}
								</Button>
							</CardContent>
						</Card>
					</div>
				)}
			</QueryView>
		</PageContainer>
	);
}

function CartLineRow({
	full,
	line,
	onChange,
}: {
	/** The whole cart is at its limit, so nothing can be added. */
	full: boolean;
	line: CartLine;
	onChange: (op: CartOp) => void;
}) {
	return (
		<div className="flex items-center gap-3 p-3">
			<PictureOrBlock className="aspect-square size-14 shrink-0 rounded-md">
				<ItemTile className="shrink-0" item={line.item} size="sm" />
			</PictureOrBlock>
			<div className="min-w-0 flex-1">
				<p className="truncate font-medium text-sm">
					<ColouredText text={shownName(line.item)} />
				</p>
				<QualityTag quality={line.item.quality} />
			</div>
			<div className="flex items-center gap-1">
				<Button
					aria-label="Remove one"
					onClick={() => onChange("dec")}
					size="icon-sm"
					variant="outline"
				>
					<MinusIcon />
				</Button>
				<span className="w-8 text-center text-sm tabular-nums">
					{line.quantity}
				</span>
				<Button
					aria-label="Add one"
					disabled={full}
					onClick={() => onChange("inc")}
					size="icon-sm"
					variant="outline"
				>
					<PlusIcon />
				</Button>
			</div>
			<div className="w-24 text-right">
				<p className="flex items-center justify-end gap-1 text-sm tabular-nums">
					<Credits cents={line.lineTotal} />
				</p>
				<p className="flex items-center justify-end gap-1 text-muted-foreground text-xs tabular-nums">
					<Credits cents={line.unitPrice} /> each
				</p>
			</div>
			<Button
				aria-label="Remove from cart"
				onClick={() => onChange("remove")}
				size="icon-sm"
				variant="ghost"
			>
				<Trash2Icon />
			</Button>
		</div>
	);
}
