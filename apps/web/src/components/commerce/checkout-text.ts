// The words for where a card payment stands, on /success and on /billing.
import type { CheckoutState } from "@hype/contracts/commerce";
import type { Route } from "next";

import type { BillingHistory } from "./types";

/**
 * What /success knows: the checkout's state, or "unknown" without a checkout
 * of this player's (no reference in the address, signed out, someone else's).
 */
export type CheckoutView = CheckoutState | "unknown";

/** Heading and explanation of /success per state. */
export const CHECKOUT_TEXT: Record<
	CheckoutView,
	{ description: string; title: string }
> = {
	delivered: {
		description: "Thank you! Your purchase is on your account.",
		title: "Payment received",
	},
	failed: {
		description:
			"We could not deliver this purchase. Staff have been told. If you hear nothing, open a ticket.",
		title: "Not delivered",
	},
	paid: {
		description:
			"Thank you! Staff will now send you the items with a Steam trade offer.",
		title: "Payment received",
	},
	refunded: {
		description: "This payment was refunded.",
		title: "Refunded",
	},
	unknown: {
		description:
			"If your payment went through, it is listed under Billing on the account that paid.",
		title: "Your payment",
	},
	waiting: {
		description:
			"This usually takes less than a minute, and this page updates by itself. You can also leave it: we deliver your purchase as soon as the payment is confirmed.",
		title: "Confirming your payment",
	},
};

/** /success for one checkout; Polar sends the buyer to the same address. */
export const checkoutPath = (checkoutId: string): Route =>
	`/success?${new URLSearchParams({ checkout_id: checkoutId })}` as Route;

const CHECKOUT_NAME: Record<string, string | undefined> = {
	exchange: "TF2 items",
	"exp-pack": "EXP pack",
	"gem-pack": "Gems",
	giftcard: "Gift card",
	"titan-plus": "Titan+",
};

/** What a checkout is for, before its payment names the product. */
export const checkoutName = (slug: string): string =>
	CHECKOUT_NAME[slug] ?? "Card payment";

interface StatusBadge {
	label: string;
	variant: "default" | "destructive" | "outline";
}

const PAYMENT_STATUS: Record<string, StatusBadge | undefined> = {
	failed: { label: "Not delivered", variant: "destructive" },
	fulfilled: { label: "Delivered", variant: "default" },
	partially_refunded: { label: "Partly refunded", variant: "outline" },
	processing: { label: "Waiting", variant: "outline" },
	refunded: { label: "Refunded", variant: "outline" },
};

/**
 * The badge of a card payment. Paid TF2 items are sent by staff later, so
 * their payment is "Paid"; the order's own page says when they were sent.
 */
export function paymentStatus({
	slug,
	status,
}: Pick<BillingHistory["payments"][number], "slug" | "status">): StatusBadge {
	if (slug === "exchange" && status === "fulfilled") {
		return { label: "Paid", variant: "default" };
	}
	return PAYMENT_STATUS[status] ?? { label: status, variant: "outline" };
}
