import type { BotOrderWay } from "@hype/contracts/bot-exchange";
import type { ReactNode } from "react";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { formatNumberFull } from "@/lib/format";

import { formatUsd } from "../format";
import type { Pair } from "./pairs";
import { assetText, packBonus, type SwapFacts, type SwapQuote } from "./quote";

interface Row {
	label: string;
	value: ReactNode;
}

const WITHIN_A_DAY = "Steam trade offer within 24 hours";

const gems = (amount: number) => (
	<CurrencyAmount amount={amount} currency="gems" />
);
const credits = (amount: number) => (
	<CurrencyAmount amount={amount} currency="credits" />
);

function cardRows(pair: Pair, facts: SwapFacts): Row[] {
	const stock = pair.get === "keys" ? facts.stock.key : facts.stock.refined;
	return [
		...(stock.priceCents
			? [{ label: "Price", value: `${formatUsd(stock.priceCents)} each` }]
			: []),
		{ label: "Fee", value: "None, we cover the payment fees" },
		{ label: "Delivery", value: WITHIN_A_DAY },
		{ label: "In stock", value: formatNumberFull(stock.quantity) },
	];
}

function tradeRate(pair: Pair, facts: SwapFacts, quote: SwapQuote): Row | null {
	const { trade } = facts;
	if (!trade) {
		return null;
	}
	if (pair.get === "plus") {
		return trade.config
			? {
					label: "Rate",
					value: `1 month = ${assetText("keys", trade.config.keysPerMonth)}`,
				}
			: null;
	}
	if (pair.get === "credits") {
		const bonus = packBonus(quote, facts);
		return bonus > 0
			? {
					label: "Pack bonus",
					value: (
						<span className="text-success">
							{credits(bonus)} more than converting the gems
						</span>
					),
				}
			: null;
	}
	const rate =
		pair.pay === "keys" ? trade.rates.gemsPerKey : trade.rates.gemsPerRefined;
	return rate
		? {
				label: "Rate",
				value: (
					<>
						{assetText(pair.pay, 1)} = {gems(rate)}
					</>
				),
			}
		: null;
}

function tradeRows({
	facts,
	firstTime,
	pair,
	quote,
	way,
}: DetailsProps): Row[] {
	const { trade } = facts;
	const rate = tradeRate(pair, facts, quote);
	const rows: Row[] = [
		...(rate ? [rate] : []),
		{ label: "Fee", value: "None" },
		{
			label: "Delivery",
			value: trade?.bot
				? "Right after the Steam trade"
				: "After staff confirm the trade",
		},
	];
	if (trade?.bot && trade.config) {
		rows.push({
			label:
				way === "bot" ? "Time to accept the offer" : "Time to send the offer",
			value: `${trade.config.orderTtlMinutes} minutes`,
		});
	}
	if (pair.get === "plus" && firstTime) {
		rows.push({
			label: "First subscription",
			value: <span className="text-success">1 extra month for free</span>,
		});
	}
	return rows;
}

function rowsOf(props: DetailsProps): Row[] {
	const { facts, pair } = props;
	switch (pair.kind) {
		case "convert":
			return [
				{
					label: "Rate",
					value: (
						<>
							{gems(1)} = {credits(facts.gemCreditCents)}
						</>
					),
				},
				{ label: "Fee", value: "None" },
				{ label: "Delivery", value: "At once" },
			];
		case "card":
			return cardRows(pair, facts);
		default:
			return tradeRows(props);
	}
}

interface DetailsProps {
	facts: SwapFacts;
	/** The first Titan+ payment gets a bonus month. */
	firstTime: boolean;
	pair: Pair;
	quote: SwapQuote;
	/** Who makes the Steam offer. */
	way: BotOrderWay;
}

/** Rate, fee and delivery, before the player confirms. */
export function SwapDetails(props: DetailsProps) {
	return (
		<dl className="space-y-1.5 px-1 text-sm">
			{rowsOf(props).map((row) => (
				<div className="flex justify-between gap-4" key={row.label}>
					<dt className="shrink-0 text-muted-foreground">{row.label}</dt>
					<dd className="text-right tabular-nums">{row.value}</dd>
				</div>
			))}
		</dl>
	);
}
