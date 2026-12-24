"use client";

// The swap card's one main button, or what stands in its place: the Steam
// trade URL that is still missing, or trades that could not be read (#1734,
// #1738).

import { Button } from "@hype/ui/components/button";
import { Skeleton } from "@hype/ui/components/skeleton";
import { type ReactNode, useState } from "react";

import { withCurrency } from "@/components/core/currency-amount";
import { QueryError } from "@/components/site/query-state";
import { BackpackNotice } from "@/components/tradebot/panel/bot-offer";
import { whyNoOffer } from "@/components/tradebot/panel/bot-offer-view";
import { OrderWayChoice } from "@/components/tradebot/panel/order-way-choice";
import { writeOrderWay } from "@/components/tradebot/panel/saved-order-way";
import { quote as botQuote } from "@/components/tradebot/panel/view";

import { usePlaceOrder } from "../exchange/metal-desk";
import { TradeUrlNeeded } from "../exchange/trade-url-needed";
import { formatUsd } from "../format";
import type { ExchangeOrder } from "../types";
import { KeysByHand } from "./keys-by-hand";
import { useCardCheckout, useConvert } from "./use-place";
import type { Swap } from "./use-swap";

interface PlaceProps {
	reasonId: string;
	swap: Swap;
}

/** Why it is off, and the button that keeps the action's name. */
function MainButton({
	busy,
	children,
	onClick,
	reasonId,
	swap: { quote },
}: PlaceProps & {
	busy: boolean;
	children: ReactNode;
	onClick: () => void;
}) {
	return (
		<div className="space-y-2">
			<p
				className="px-1 text-sm text-warning empty:hidden"
				id={reasonId}
				role="status"
			>
				{withCurrency(quote.reason)}
			</p>
			<Button
				aria-describedby={quote.reason ? reasonId : undefined}
				busy={busy}
				className="h-12 w-full text-base"
				disabled={!quote.ready}
				onClick={onClick}
				size="lg"
			>
				{children}
			</Button>
		</div>
	);
}

/** The conversion that just went through. */
function Receipt({ order }: { order: ExchangeOrder }) {
	return (
		<div className="rounded-lg bg-tint p-3 text-sm" role="status">
			<p className="font-medium">Converted</p>
			<p className="mt-1 break-all text-muted-foreground text-xs">
				Reference {order.txHash}
			</p>
		</div>
	);
}

function ConvertAction(props: PlaceProps) {
	const { swap } = props;
	const [done, setDone] = useState<ExchangeOrder | null>(null);
	const convert = useConvert((order) => {
		setDone(order);
		swap.setRaw("");
	});
	return (
		<div className="space-y-3">
			{done ? <Receipt order={done} /> : null}
			<MainButton
				{...props}
				busy={convert.isPending}
				onClick={() => convert.mutate(swap.quote.amount)}
			>
				Convert gems
			</MainButton>
		</div>
	);
}

function CardAction(props: PlaceProps) {
	const { pair, quote } = props.swap;
	const checkout = useCardCheckout();
	return (
		<MainButton
			{...props}
			busy={checkout.isPending}
			onClick={() =>
				checkout.mutate({
					quantity: quote.get,
					type: pair.get === "keys" ? "key" : "refined",
				})
			}
		>
			{quote.ready ? `Pay ${formatUsd(quote.pay)}` : "Pay by card"}
		</MainButton>
	);
}

/** An order for the bot: it sends an offer, or the page shows the code and the trade link. */
function BotAction(props: PlaceProps) {
	const { pair, quote, trades } = props.swap;
	const { way } = trades;
	const { create } = trades.bot;
	const start = () => {
		const { get, pay } = pair;
		const offer =
			trades.config &&
			(pay === "keys" || pay === "refined") &&
			(get === "plus" || get === "gems" || get === "credits")
				? botQuote(trades.config, {
						amount: quote.amount,
						give: pay,
						want: get,
					})
				: null;
		if (offer) {
			create.mutate({ ...offer.request, way });
		}
	};
	return (
		<div className="space-y-3">
			{quote.closed ? null : (
				<OrderWayChoice
					onWay={writeOrderWay}
					way={way}
					whyNot={whyNoOffer(trades.config)}
				/>
			)}
			{way === "bot" &&
			quote.ready &&
			(pair.pay === "keys" || pair.pay === "refined") ? (
				<BackpackNotice count={quote.pay} give={pair.pay} />
			) : null}
			{quote.closed ? null : (
				<p className="px-1 text-muted-foreground text-xs">
					Your Steam account needs the Steam Guard Mobile Authenticator, or
					Steam puts the trade on hold.
				</p>
			)}
			<MainButton {...props} busy={create.isPending} onClick={start}>
				Start trade
			</MainButton>
		</div>
	);
}

/** An order that staff check: it tells them which metal to look for. */
function DeskAction(props: PlaceProps) {
	const { pair, quote, trades } = props.swap;
	const place = usePlaceOrder();
	if (pair.get === "plus" && quote.ready && trades.desk?.tradeUrl) {
		return <KeysByHand keys={quote.pay} tradeUrl={trades.desk.tradeUrl} />;
	}
	return (
		<div className="space-y-3">
			{quote.closed ? null : (
				<p className="px-1 text-muted-foreground text-xs">
					Placing an order changes no balance. It tells staff what to look for.
					After they confirm the Steam trade, the amount is added to your
					account.
				</p>
			)}
			<MainButton
				{...props}
				busy={place.isPending}
				onClick={() =>
					place.mutate({
						refined: quote.pay,
						want: pair.get === "credits" ? "credits" : "gems",
					})
				}
			>
				{pair.get === "plus" ? "Send trade offer" : "Place order"}
			</MainButton>
		</div>
	);
}

export function SwapAction({
	hasTradeUrl,
	...props
}: PlaceProps & { hasTradeUrl: boolean }) {
	const { pair, trades } = props.swap;
	if (pair.kind === "convert") {
		return <ConvertAction {...props} />;
	}
	if (pair.kind === "trade") {
		if (trades.failed) {
			// Never a trade link without knowing the player's order.
			return (
				<QueryError
					error={trades.failed}
					onRetry={trades.retry}
					title="Couldn't load trades"
				/>
			);
		}
		if (trades.loading) {
			return <Skeleton className="h-12 w-full rounded-lg" />;
		}
	}
	if (!hasTradeUrl) {
		return (
			<div className="rounded-xl bg-tint px-4" data-needs-trade-url="">
				<TradeUrlNeeded />
			</div>
		);
	}
	if (pair.kind === "card") {
		return <CardAction {...props} />;
	}
	return trades.terms?.bot ? (
		<BotAction {...props} />
	) : (
		<DeskAction {...props} />
	);
}
