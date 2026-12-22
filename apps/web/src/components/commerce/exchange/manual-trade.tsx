"use client";

import { Alert, AlertDescription, AlertTitle } from "@hype/ui/components/alert";
import { Button } from "@hype/ui/components/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import { Input } from "@hype/ui/components/input";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
	ArrowRightIcon,
	ExternalLinkIcon,
	PauseCircleIcon,
} from "lucide-react";
import Link from "next/link";
import { ConfirmButton } from "@/components/core/confirm-button";
import { CurrencyIcon } from "@/components/core/currency-icon";
import { Credits, Num } from "@/components/core/num";
import { CardArt } from "@/components/site/card-art";
import { QueryView } from "@/components/site/query-state";
import { RelativeTime } from "@/components/site/relative-time";
import { itemArt } from "@/components/tradebot/panel/view";
import { api } from "@/lib/api-client";
import {
	countLabel,
	formatCredits,
	formatDate,
	formatNumber,
} from "@/lib/format";
import { livePoll } from "@/lib/query-policy";
import { toast } from "@/lib/toast";

import {
	useAttemptKeys,
	useCommerceMeta,
	useInvalidateCommerce,
} from "../hooks";
import { toastError } from "../use-api-error";
import { ConvertRow, useAmount } from "./convert-cards";
import { SAMPLE_METAL_DESK } from "./exchange-sample";
import { ManualKeysCard } from "./manual-keys-card";
import type { MetalDesk, MetalOrder } from "./types";

const DESK_KEY = ["commerce", "metal"] as const;
/** Gem packs, in Refined Metal. */
const GEM_PACKS = [1, 5, 10, 30];

const refinedLabel = (n: number) => `${formatNumber(n)} Refined Metal`;
const payout = (order: Pick<MetalOrder, "amount" | "want">) =>
	order.want === "credits"
		? formatCredits(order.amount, { unit: true })
		: countLabel(order.amount, "gem");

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

function usePlaceOrder() {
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
		onSuccess: async (res, input) => {
			attempts.done(`metal:${input.want}:${input.refined}`);
			toast.success(
				`Order recorded. Now send ${refinedLabel(res.order.refined)} by Steam trade.`
			);
			await invalidate();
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
		onSuccess: async () => {
			toast.success("Order cancelled. Nothing was credited.");
			await invalidate();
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
					confirmLabel="Cancel order"
					description="The order is closed and nothing is credited. If you already sent the metal, do not cancel: open a support ticket instead."
					destructive
					disabled={cancel.isPending}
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

function LastOrder({ order }: { order: MetalOrder | null }) {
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

const HOW =
	"Placing an order changes no balance. It tells staff what to look for. After they confirm the Steam trade, the amount is added to your account.";

type Place = ReturnType<typeof usePlaceOrder>;

/** State how much Refined Metal you send, get a recorded order. */
function BuyGemsCard({ desk, place }: { desk: MetalDesk; place: Place }) {
	const { gemsPerRefined, maxRefined, order } = desk;
	const amount = useAmount(maxRefined);
	return (
		<Card size="sm">
			<CardHeader>
				<CardTitle>Buy gems with Refined Metal</CardTitle>
				<CardDescription>
					1 Refined Metal = <Num value={gemsPerRefined} /> gems. {HOW}
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-2">
				<ConvertRow
					get={countLabel(amount.n * gemsPerRefined, "gem")}
					give={refinedLabel(amount.n)}
					input={
						<Input
							aria-label="Refined Metal you will send"
							disabled={Boolean(order)}
							inputMode="numeric"
							max={maxRefined}
							min={1}
							onChange={(e) => amount.setRaw(e.target.value)}
							placeholder="Refined Metal you will send"
							type="number"
							value={amount.raw}
						/>
					}
				/>
				<p className="text-muted-foreground text-xs">
					{order
						? "You have an order waiting. Cancel it to place another."
						: `Up to ${formatNumber(maxRefined)} Refined Metal per order, one order at a time.`}
				</p>
			</CardContent>
			<CardFooter>
				<Button
					disabled={!amount.valid || Boolean(order) || place.isPending}
					onClick={() =>
						place.mutate(
							{ refined: amount.n, want: "gems" },
							{ onSuccess: () => amount.setRaw("") }
						)
					}
				>
					Place order
				</Button>
			</CardFooter>
		</Card>
	);
}

/** Fixed packs of gems or credits for Refined Metal, same order flow. */
function Packs({ desk, place }: { desk: MetalDesk; place: Place }) {
	const gemCents = useCommerceMeta().data?.sellGemCreditCents;
	const { creditPackages, gemsPerRefined, maxRefined, order } = desk;
	const packs = [
		...GEM_PACKS.filter((refined) => refined <= maxRefined).map((refined) => ({
			bonus: 0,
			get: countLabel(refined * gemsPerRefined, "gem"),
			refined,
			want: "gems" as const,
		})),
		...creditPackages.map((p) => ({
			// Against the same metal taken as gems and converted to credits.
			bonus: gemCents
				? p.creditsCents - p.refined * gemsPerRefined * gemCents
				: 0,
			get: formatCredits(p.creditsCents, { unit: true }),
			refined: p.refined,
			want: "credits" as const,
		})),
	];
	return (
		<ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
			{packs.map((pack) => (
				<li
					className="group flex flex-col gap-3 rounded-xl bg-card p-4"
					key={`${pack.want}-${pack.refined}`}
				>
					<div className="flex items-center gap-3">
						<CardArt size="sm" src={itemArt("refined", pack.refined)} />
						<div className="min-w-0 space-y-0.5">
							<p className="flex items-center gap-1.5 text-muted-foreground text-sm">
								<span className="tabular-nums">
									{refinedLabel(pack.refined)}
								</span>
								<ArrowRightIcon aria-hidden="true" className="size-3.5" />
							</p>
							<p className="flex items-center gap-1.5 font-display font-extrabold text-lg uppercase tabular-nums leading-tight">
								<CurrencyIcon
									className="size-5"
									currency={pack.want === "gems" ? "gems" : "credits"}
								/>
								{pack.get}
							</p>
							{pack.bonus > 0 ? (
								<p className="text-success text-xs">
									<Credits cents={pack.bonus} /> more than converting the gems
								</p>
							) : null}
						</div>
					</div>
					<Button
						className="mt-auto"
						disabled={Boolean(order) || place.isPending}
						onClick={() =>
							place.mutate({ refined: pack.refined, want: pack.want })
						}
						variant="secondary"
					>
						Order
					</Button>
				</li>
			))}
		</ul>
	);
}

/**
 * Trades that staff check by hand, for a site whose trade bot is not set up
 * or paused: metal for gems or credits, and (`keys`) keys for Titan+.
 */
export function ManualTrade({
	keys,
	keysFirst,
}: {
	keys: boolean;
	keysFirst: boolean;
}) {
	const desk = useDesk();
	const place = usePlaceOrder();
	return (
		<QueryView
			data={desk.data}
			error={desk.error}
			errorTitle="Couldn't load metal orders"
			label="Loading metal orders"
			onRetry={() => desk.refetch()}
			sample={SAMPLE_METAL_DESK}
		>
			{(data) => {
				if (!data.tradeUrl) {
					return (
						<Alert>
							<PauseCircleIcon />
							<AlertTitle>Trades are paused</AlertTitle>
							<AlertDescription>
								Please try again later. Do not send items to any account until
								this page shows an order.
							</AlertDescription>
						</Alert>
					);
				}
				const keysCard = keys ? (
					<ManualKeysCard tradeUrl={data.tradeUrl} />
				) : null;
				return (
					<div className="space-y-4">
						<WaitingOrder desk={data} />
						<LastOrder order={data.order ? null : data.last} />
						{keysFirst && keysCard ? keysCard : null}
						<BuyGemsCard desk={data} place={place} />
						<Packs desk={data} place={place} />
						{!keysFirst && keysCard ? keysCard : null}
					</div>
				);
			}}
		</QueryView>
	);
}
