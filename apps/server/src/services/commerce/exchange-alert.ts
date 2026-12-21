// Staff alert in Discord for each new Gems Exchange order a person has to
// handle: a gem withdrawal (staff deliver or approve it for the bot), a metal
// order (staff confirm the Steam trade) and a paid TF2 key / refined order
// (staff deliver it). Orders the trade bot finishes by itself never get one.
// Posted to the staff alerts webhook, SUPPORT_DISCORD_WEBHOOK_URL (unset → no
// alerts).
//
// The alert holds no personal data: the order id, its kind, the amount and a
// link to the admin queue. Call it after the order's transaction committed;
// it never throws and never makes the order wait.
import type { ExchangeOrderType } from "@hype/db";

import { ENV } from "../../env.server";
import { logEvent } from "../../lib/request-log";
import { absoluteSiteUrl } from "../../lib/site";
import { cardMessage } from "../discord-feeds/card";
import { WEBHOOK_RE } from "../discord-feeds/webhooks";
import { SCRAP_PER_REFINED } from "./constants";

/** Admin page listing the orders that wait for staff. */
export const EXCHANGE_QUEUE_PATH = "/admin/commerce/orders";

/** Discord gets this long; then the alert is dropped (a missed alert is fine). */
const TIMEOUT_MS = 5000;
const ALERT_COLOR = 0xff_9d_00;

/** Only what the alert may show. Nothing about the player goes in here. */
export interface ExchangeAlertOrder {
	amount: number;
	id: string;
	metalRefined?: number | null;
	type: ExchangeOrderType;
}

type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export interface ExchangeAlertDeps {
	fetchImpl?: FetchLike;
	/** The webhook; default: the server's setting (none while testing). */
	webhook?: string | null;
}

/** The configured webhook, or null when unset or not a Discord webhook. */
export function exchangeWebhook(
	env: { SUPPORT_DISCORD_WEBHOOK_URL?: string } = ENV
): string | null {
	const url = env.SUPPORT_DISCORD_WEBHOOK_URL?.trim();
	return url && WEBHOOK_RE.test(url) ? url : null;
}

const refined = (n: number) =>
	`${Number(n.toFixed(2)).toLocaleString("en-US")} Refined Metal`;

/** "3 Refined Metal", "6,000 gems for 2 Refined Metal", … */
export function exchangeAmountText(order: ExchangeAlertOrder): string {
	const metal = refined(order.metalRefined ?? 0);
	switch (order.type) {
		case "Withdraw Gems":
			return refined(order.amount / SCRAP_PER_REFINED);
		case "Buy Gems":
			return `${order.amount.toLocaleString("en-US")} gems for ${metal}`;
		case "Buy Credits":
			return `$${(order.amount / 100).toFixed(2)} credits for ${metal}`;
		case "Buy Keys":
			return `${order.amount.toLocaleString("en-US")} keys`;
		case "Buy Refined":
			return refined(order.amount);
		default:
			return order.amount.toLocaleString("en-US");
	}
}

/** The Discord message: order id, kind, amount and the queue link only. */
export function exchangeAlertMessage(
	order: ExchangeAlertOrder
): Record<string, unknown> {
	return cardMessage({
		color: ALERT_COLOR,
		description: [
			`Order: \`${order.id}\``,
			`Kind: ${order.type}`,
			`Amount: ${exchangeAmountText(order)}`,
			`[Open the order queue](${absoluteSiteUrl(EXCHANGE_QUEUE_PATH)})`,
		].join("\n"),
		title: `New exchange order needs staff: ${order.type}`,
		url: EXCHANGE_QUEUE_PATH,
	});
}

/** Posts the alert. Never throws; "off" when no webhook is set. */
export async function postExchangeAlert(
	order: ExchangeAlertOrder,
	deps: ExchangeAlertDeps = {}
): Promise<"failed" | "off" | "sent"> {
	const {
		fetchImpl = fetch,
		webhook = ENV.NODE_ENV === "test" ? null : exchangeWebhook(),
	} = deps;
	if (!webhook) {
		return "off";
	}
	try {
		const res = await fetchImpl(webhook, {
			body: JSON.stringify(exchangeAlertMessage(order)),
			headers: { "content-type": "application/json" },
			method: "POST",
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		if (res.ok) {
			return "sent";
		}
		logEvent("warn", {
			action: "exchange.alert.not-sent",
			exchange: { status: res.status },
		});
	} catch (error) {
		logEvent("warn", { action: "exchange.alert.not-sent" }, error);
	}
	return "failed";
}

/** Fire and forget: the order never waits for, or fails with, Discord. */
export function alertExchangeOrder(order: ExchangeAlertOrder): void {
	postExchangeAlert(order).catch(() => undefined);
}
