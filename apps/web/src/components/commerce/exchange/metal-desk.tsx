"use client";

// Metal orders that staff check by hand, for a site whose trade bot is not set
// up or paused: the order the player waits for, and how one is placed.

import { Button } from "@hype/ui/components/button";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ExternalLinkIcon } from "lucide-react";
import Link from "next/link";
import { ConfirmButton } from "@/components/core/confirm-button";
import { CurrencyAmount } from "@/components/core/currency-amount";
import { RelativeTime } from "@/components/site/relative-time";
import { api } from "@/lib/api-client";
import { formatDate, formatNumber } from "@/lib/format";
import { livePoll } from "@/lib/query-policy";
import { toast } from "@/lib/toast";

import { useAttemptKeys, useInvalidateCommerce } from "../hooks";
import { toastError } from "../use-api-error";
import type { MetalDesk, MetalOrder } from "./types";

const DESK_KEY = ["commerce", "metal"] as const;

const refinedLabel = (n: number) => `${formatNumber(n)} Refined Metal`;
const payout = (order: Pick<MetalOrder, "amount" | "want">) => (
	<CurrencyAmount amount={order.amount} currency={order.want} />
);

/** The player's metal order and the rates of the orders staff check. */
export function useDesk() {
	return useQuery({
		queryFn: () => api.get<MetalDesk>("/api/commerce/exchange/metal"),
		queryKey: DESK_KEY,
		// A waiting order changes when staff act on it.
		refetchInterval: livePoll<MetalDesk>((data) =>
			data?.order ? 30_000 : false
		),
		retry: false,
	});
}

/** Tells staff which metal to look for; nothing is credited yet. */
export function usePlaceOrder() {
	const attempts = useAttemptKeys();
	const invalidate = useInvalidateCommerce();
	return useMutation({
		mutationFn: (input: { refined: number; want: "gems" | "credits" }) =>
			api.post<{ order: MetalOrder }>("/api/commerce/exchange/metal", input, {
				idempotencyKey: attempts.keyFor(`metal:${input.want}:${input.refined}`),
			}),
		onError: (e, input) => {
			attempts.settle(`metal:${input.want}:${input.refined}`, e);
			toastError(e);
		},
		onSuccess: (res, input) => {
			attempts.done(`metal:${input.want}:${input.refined}`);
			toast.success(
				`Order recorded. Now send ${refinedLabel(res.order.refined)} by Steam trade.`
			);
			invalidate();
		},
	});
}

/** The caller's waiting order: what to do next, and that nothing is credited yet. */
export function WaitingOrder({ desk }: { desk: MetalDesk }) {
	const invalidate = useInvalidateCommerce();
	const { order } = desk;
	const cancel = useMutation({
		mutationFn: (id: string) =>
			api.post(`/api/commerce/exchange/metal/${id}/cancel`),
		onError: (e) => toastError(e),
		onSuccess: () => {
			toast.success("Order cancelled. Nothing was credited.");
			invalidate();
		},
	});
	if (!order) {
		return null;
	}
	return (
		<div className="space-y-3 rounded-xl bg-warning/10 p-4" role="status">
			<div>
				<p className="font-display font-extrabold text-lg uppercase">
					Waiting for staff to confirm your trade
				</p>
				<p className="text-sm">
					You said you are sending {refinedLabel(order.refined)} for{" "}
					{payout(order)}. Nothing is added to your account until a staff member
					has seen the metal arrive.
				</p>
			</div>
			<ol className="list-inside list-decimal space-y-1 text-sm">
				<li>
					Send exactly {refinedLabel(order.refined)} in one Steam trade offer.
				</li>
				<li>A staff member checks the trade and confirms your order.</li>
				<li>
					The order closes by itself{" "}
					<RelativeTime date={order.expiresAt} withTitle /> if no trade was
					confirmed. Then nothing is credited.
				</li>
			</ol>
			<div className="flex flex-wrap gap-2">
				{desk.tradeUrl ? (
					<Button
						nativeButton={false}
						render={
							<a
								href={desk.tradeUrl}
								rel="noopener noreferrer"
								target="_blank"
							/>
						}
					>
						Open Steam trade offer
						<ExternalLinkIcon />
					</Button>
				) : null}
				<ConfirmButton
					busy={cancel.isPending}
					confirmLabel="Cancel order"
					description="The order is closed and nothing is credited. If you already sent the metal, do not cancel: open a support ticket instead."
					destructive
					onConfirm={() => cancel.mutate(order.id)}
					size="default"
					title="Cancel this metal order?"
				>
					Cancel order
				</ConfirmButton>
				<Button
					nativeButton={false}
					render={<Link href="/orders" />}
					variant="ghost"
				>
					My orders
				</Button>
			</div>
		</div>
	);
}

/** What became of the order before, when staff closed it. */
export function LastOrder({ order }: { order: MetalOrder | null }) {
	if (order?.state !== "closed") {
		return null;
	}
	return (
		<p className="rounded-lg bg-tint px-3 py-2 text-muted-foreground text-sm">
			Your last metal order ({refinedLabel(order.refined)} for {payout(order)},{" "}
			{formatDate(order.createdAt)}) was closed and nothing was credited.
			{order.note ? ` ${order.note}.` : ""}
		</p>
	);
}
