import { formatMoney, formatNumber } from "@/lib/format";

import type {
	BillingHistory,
	ExchangeOrder,
	MonthlyGoal,
	OrderStatus,
} from "./types";

export const SCRAP_PER_REFINED = 9;

const TRAILING_ZERO_DECIMALS = /\.00$/;

export { gemsToUsd } from "@hype/contracts/money";

/** Cents of `currency` (default USD) → "$12.34" / "SGD 12.34". */
export const formatUsd = (cents: number, currency = "USD") =>
	new Intl.NumberFormat("en-US", {
		currency: currency.toUpperCase(),
		style: "currency",
	}).format(cents / 100);

/**
 * /billing header action: the Polar customer portal only exists once the
 * account has paid by card; everyone else gets a link to /plus.
 */
export const billingAction = (
	history: BillingHistory | null | undefined
): "portal" | "plus" => (history?.payments.length ? "portal" : "plus");

/** Display figures of the monthly goal, each amount in its own currency. */
export function goalSummary(goal: MonthlyGoal) {
	const percent =
		goal.targetCents > 0
			? Math.round((goal.raisedCents / goal.targetCents) * 100)
			: 0;
	return {
		others: (goal.otherCurrencies ?? [])
			.map((o) => formatMoney(o.amountCents / 100, o.currency))
			.join(", "),
		percent: Math.min(100, Math.max(0, percent)),
		raised: formatMoney(goal.raisedCents / 100, goal.currency),
		target: formatMoney(goal.targetCents / 100, goal.currency),
	};
}

/** 2 decimals with a trailing ".00" stripped (legacy refined display). */
export const formatRefined = (refined: number) =>
	refined.toFixed(2).replace(TRAILING_ZERO_DECIMALS, "");

export const STATUS_LABEL: Record<OrderStatus, string> = {
	awaiting_payment: "Awaiting payment",
	awaiting_trade: "Waiting for staff",
	cancelled: "Cancelled",
	delivered: "Delivered",
	failed: "Failed",
	pending: "Pending",
	refunded: "Refunded",
};

/** Goods in words, or an amount of a site currency (credits in cents). */
export type OrderLine = { sign: "+" | "-" } & (
	| { label: string }
	| { amount: number; currency: "credits" | "gems" }
);

/** "You get / you give" lines per order type (history.php display rules). */
export function describeOrder(o: ExchangeOrder): {
	get: OrderLine;
	give: OrderLine | null;
} {
	switch (o.type) {
		case "Withdraw Gems": {
			const refined = o.amount / SCRAP_PER_REFINED;
			return {
				get: { label: `${formatRefined(refined)} Refined Metal`, sign: "+" },
				give: {
					amount: o.gemsSpent || Math.round(refined * 1000),
					currency: "gems",
					sign: "-",
				},
			};
		}
		case "Buy Gems":
			return {
				get: { amount: o.amount, currency: "gems", sign: "+" },
				give: {
					// A metal order states its metal; older rows only have the gems.
					label: `${formatRefined(o.metalRefined || o.amount / 1000)} Refined Metal`,
					sign: "-",
				},
			};
		case "Sell Gems":
			return {
				get: { amount: o.amount * 30, currency: "credits", sign: "+" },
				give: { amount: o.amount, currency: "gems", sign: "-" },
			};
		case "Buy Credits":
			return {
				get: { amount: o.amount, currency: "credits", sign: "+" },
				give: o.metalRefined
					? {
							label: `${formatRefined(o.metalRefined)} Refined Metal`,
							sign: "-",
						}
					: null,
			};
		case "Buy Keys":
			return {
				get: { label: `${formatNumber(o.amount)} Keys`, sign: "+" },
				give: { label: formatUsd(o.priceCents), sign: "-" },
			};
		default:
			return {
				get: { label: `${formatNumber(o.amount)} Refined Metal`, sign: "+" },
				give: { label: formatUsd(o.priceCents), sign: "-" },
			};
	}
}
