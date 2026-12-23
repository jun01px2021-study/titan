// What follows from a card payment's outcome (./polar handleOrderPaid): its
// checkout learns which payment came in, and a payment that delivered nothing
// is told to the player and to staff, once each.
//
// The player's notification is written in the payment's own transaction, so a
// redelivery (which finds the payment settled) never writes a second one. The
// staff alert is posted after the commit in the staff tickets channel, the
// "tickets" feed like ./exchange-alert, which keeps one post per payment;
// commerce-recover-card-orders posts it again if the server stopped in
// between.
import type { PolarOrder } from "@hype/auth/lib/polar-hooks";
import { CheckoutIntentModel, PaymentOrderModel } from "@hype/db";

import { ENV } from "../../env.server";
import { logEvent } from "../../lib/request-log";
import { cardMessage } from "../discord-feeds/card";
import {
	type PostDeps,
	type PostResult,
	postToFeed,
} from "../discord-feeds/post";
import type { ClientSession, ObjectId } from "./types";
import { notify } from "./users";

const ALERT_COLOR = 0xff_3b_30;

/** Notification type of a card payment that delivered nothing. */
export const PAYMENT_FAILED_TYPE = "commerce.payment.failed";

/**
 * Note on the checkout which payment came in for it. The first one stays;
 * without a session it fills in payments from before checkouts kept this.
 */
export async function linkCheckout(
	checkoutId: string,
	userId: ObjectId | string,
	paymentOrderId: ObjectId,
	session?: ClientSession
): Promise<void> {
	await CheckoutIntentModel.updateOne(
		{ paymentOrderId: null, polarCheckoutId: checkoutId, userId },
		{ $set: { paymentOrderId } },
		session ? { session } : {}
	);
}

/** The player's message; a free trial or a 100% code charged nothing. */
export function failedPaymentText(
	order: Pick<PolarOrder, "description" | "product" | "totalAmount">
): string {
	const product = order.product?.name ?? order.description;
	return order.totalAmount > 0
		? `Your card payment for ${product} came in, but we could not deliver it. Staff have been told. If you hear nothing, open a ticket on the Support page.`
		: `Your order for ${product} was not delivered: nothing was charged for it.`;
}

/** In the payment's transaction, right after its status was saved. */
export async function recordPaymentOutcome(
	order: PolarOrder,
	userId: string | null,
	paymentOrderId: ObjectId,
	outcome: { status: "failed" | "fulfilled" },
	session: ClientSession
): Promise<void> {
	if (!userId) {
		return;
	}
	if (order.checkoutId) {
		await linkCheckout(order.checkoutId, userId, paymentOrderId, session);
	}
	if (outcome.status === "failed") {
		await notify(
			{
				message: failedPaymentText(order),
				payload: {
					href: "/billing",
					paymentOrderId: String(paymentOrderId),
				},
				recipientId: userId,
				title: "Order Not Delivered",
				type: PAYMENT_FAILED_TYPE,
			},
			session
		);
	}
}

/** Only what the alert may show. Nothing about the player goes in here. */
export interface FailedPayment {
	amountCents: number;
	currency: string;
	fulfilment?: unknown;
	polarOrderId: string;
	productName: string;
}

/** Why it failed, as ./polar recorded it. */
function reasonOf(fulfilment: unknown): string {
	const reason =
		typeof fulfilment === "object" &&
		fulfilment !== null &&
		"reason" in fulfilment
			? fulfilment.reason
			: null;
	return typeof reason === "string" && reason ? reason : "not recorded";
}

/** The Discord message: Polar order id, product, amount and reason only. */
export function failedPaymentMessage(
	payment: FailedPayment
): Record<string, unknown> {
	const amount = `${(payment.amountCents / 100).toFixed(2)} ${payment.currency.toUpperCase()}`;
	return cardMessage({
		color: ALERT_COLOR,
		description: [
			`Polar order: \`${payment.polarOrderId}\``,
			`Product: ${payment.productName}`,
			`Paid: ${amount}`,
			`Reason: ${reasonOf(payment.fulfilment)}`,
			payment.amountCents > 0
				? "Nothing was delivered. Deliver it by hand or refund the order in Polar."
				: "Nothing was charged and nothing was delivered.",
		].join("\n"),
		title: "Card payment failed to deliver",
	});
}

/** Posts the alert, once per payment ("duplicate" the next time). */
export const postFailedPayment = (
	payment: FailedPayment,
	deps: PostDeps = {}
): Promise<PostResult> =>
	postToFeed(
		"tickets",
		`payment-failed:${payment.polarOrderId}`,
		failedPaymentMessage(payment),
		{},
		deps
	);

const ALERT_FIELDS = {
	amountCents: 1,
	currency: 1,
	fulfilment: 1,
	polarOrderId: 1,
	productName: 1,
};

/** Fire and forget: the webhook never waits for, or fails with, Discord. */
export function alertFailedPayment(polarOrderId: string): void {
	if (ENV.NODE_ENV === "test") {
		return;
	}
	PaymentOrderModel.findOne({ polarOrderId, status: "failed" }, ALERT_FIELDS)
		.lean<FailedPayment>()
		.then((payment) => (payment ? postFailedPayment(payment) : null))
		.catch((error: unknown) => {
			logEvent("warn", { action: "payment.alert.not-sent" }, error);
		});
}

/**
 * Post the alert of every payment that failed since `since`; those already in
 * the channel are skipped. Returns how many were new.
 */
export async function postMissedAlerts(
	since: Date,
	deps: PostDeps = {}
): Promise<number> {
	const payments = await PaymentOrderModel.find(
		{ status: "failed", updatedAt: { $gte: since } },
		ALERT_FIELDS
	)
		.sort({ updatedAt: -1 })
		.limit(100)
		.lean<FailedPayment[]>();
	let posted = 0;
	for (const payment of payments) {
		// biome-ignore lint/performance/noAwaitInLoops: Discord limits posts per channel; send one at a time
		const result = await postFailedPayment(payment, deps);
		if (result === "sent" || result === "queued") {
			posted += 1;
		}
	}
	return posted;
}
