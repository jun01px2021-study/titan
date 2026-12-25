// A claimed order from the accept to its credit: accept the offer, wait for
// the trade (trade-wait.ts), see the items in the bot's backpack, then fulfil
// the order, or release it when the offer or the trade failed. Our own order
// offers (order-offers.ts) and the regular look (reconcile-orders.ts) come in
// after the accept.
import type { Logger } from "pino";

import { type Backend, type BackendError, isRetryable } from "./backend";
import { retry } from "./backoff";
import type { LateCredit } from "./late-credit";
import { audit } from "./logger";
import type { Outcome } from "./processor";
import {
	type SteamPort,
	type TradeExchange,
	type TradeWaitDeps,
	waitForTrade,
} from "./trade-wait";
import {
	type BotItem,
	botItemOf,
	type OfferItem,
	type OfferSnapshot,
	OfferState,
} from "./validator";

/** What an order must be paid with. */
interface Want {
	count: number;
	item: BotItem;
}

const describeItem = (i: OfferItem): string =>
	`${i.appid}/${i.contextid} ${i.market_hash_name ?? "?"}`;

interface OrderPaymentDeps extends TradeWaitDeps {
	acceptWaitMs: number;
	alarm: (event: string, fields: Record<string, unknown>) => void;
	backend: Pick<Backend, "fulfil" | "markEscrow" | "release">;
	/** Offers to skip until the given time (shared with the processor). */
	cooldown: Map<string, number>;
	fulfilAttempts: number;
	late: LateCredit;
	retryMaxMs: number;
	steam: SteamPort;
}

export class OrderPayment {
	private readonly acceptWaitMs: number;
	private readonly alarm: OrderPaymentDeps["alarm"];
	private readonly backend: OrderPaymentDeps["backend"];
	private readonly cooldown: Map<string, number>;
	private readonly fulfilAttempts: number;
	private readonly late: LateCredit;
	private readonly log: Logger;
	private readonly now: () => number;
	private readonly retryBaseMs: number;
	private readonly retryMaxMs: number;
	private readonly sleep: (ms: number) => Promise<void>;
	private readonly steam: SteamPort;
	private readonly tradeWait: TradeWaitDeps;

	constructor(deps: OrderPaymentDeps) {
		this.acceptWaitMs = deps.acceptWaitMs;
		this.alarm = deps.alarm;
		this.backend = deps.backend;
		this.cooldown = deps.cooldown;
		this.fulfilAttempts = deps.fulfilAttempts;
		this.late = deps.late;
		this.log = deps.log;
		this.now = deps.now;
		this.retryBaseMs = deps.retryBaseMs;
		this.retryMaxMs = deps.retryMaxMs;
		this.sleep = deps.sleep;
		this.steam = deps.steam;
		this.tradeWait = deps;
	}

	async acceptAndComplete(
		offer: OfferSnapshot,
		orderId: string,
		want: Want
	): Promise<Outcome> {
		const ctx = { orderId, tradeOfferId: offer.id };
		let status: "accepted" | "pending" | "escrow" | "unknown";
		try {
			status = await this.steam.accept(offer.id);
		} catch (error) {
			// Steam often errors although the accept went through: trust the offer state.
			this.log.warn(
				{ ...ctx, err: error },
				"accept call failed, checking state"
			);
			status = "unknown";
		}
		if (status === "pending") {
			// The bot holds no identity_secret and never confirms anything. Steam asking
			// for a confirmation on a receive-only offer is an anomaly: cancel and free the order.
			this.alarm("offer.confirmation_required", ctx);
			await this.steam.decline(offer.id).catch((error: unknown) => {
				this.log.warn(
					{ ...ctx, err: error },
					"cancel after confirmation request failed"
				);
			});
			return this.release(
				offer.id,
				orderId,
				"CONFIRMATION_REQUIRED",
				"confirmation"
			);
		}
		audit(this.log, "offer.accept_sent", { ...ctx, status });
		return this.awaitAndFulfil(offer.id, orderId, want);
	}

	async release(
		offerId: string,
		orderId: string,
		reason: string,
		why: string
	): Promise<Outcome> {
		await this.backend.release({ orderId, reason, tradeOfferId: offerId });
		audit(this.log, "offer.released", {
			orderId,
			reason,
			state: why,
			tradeOfferId: offerId,
		});
		this.late.forget(offerId);
		this.cooldown.set(offerId, Number.POSITIVE_INFINITY);
		return "released";
	}

	/**
	 * Wait for the offer to be Accepted and its exchange to be Complete, then
	 * fulfil; release when the offer or the trade failed. An accepted offer
	 * alone is not payment: its trade can still fail or roll back.
	 */
	async awaitAndFulfil(
		offerId: string,
		orderId: string,
		want: Want,
		waitMs = this.acceptWaitMs
	): Promise<Outcome> {
		const trade = await waitForTrade(this.tradeWait, offerId, waitMs);
		if (trade.result === "pending") {
			if (trade.escrow) {
				await this.markEscrow(offerId, orderId);
			}
			return "pending"; // reconcile picks it up
		}
		if (trade.result === "failed") {
			return this.release(offerId, orderId, trade.reason, trade.why);
		}
		return this.fulfil(offerId, orderId, want, trade.exchange);
	}

	private async fulfil(
		offerId: string,
		orderId: string,
		want: Want,
		exchange: TradeExchange
	): Promise<Outcome> {
		const ctx = { orderId, tradeOfferId: offerId };
		const { received } = exchange;
		if (received.some((i) => i.market_hash_name === undefined)) {
			this.log.warn(ctx, "received item descriptions missing; retry later");
			return "pending";
		}
		const wrong = received.filter((i) => botItemOf(i) !== want.item);
		if (received.length !== want.count || wrong.length > 0) {
			// Never report ids the bot did not verifiably receive.
			this.alarm("offer.receipt_mismatch", {
				...ctx,
				expected: `${want.count} ${want.item}`,
				received: received.length,
				wrong: wrong.map(describeItem),
			});
			return "error";
		}
		const assetIds = received.map((i) => String(i.assetid));
		if (!(await this.inBackpack(assetIds, ctx))) {
			return "pending"; // reconcile looks again
		}
		try {
			const res = await retry(
				() =>
					this.backend.fulfil({
						assetIds,
						item: want.item,
						offerState: OfferState.Accepted,
						orderId,
						receivedAt: new Date(this.now()).toISOString(),
						tradeId: exchange.tradeId,
						tradeOfferId: offerId,
						tradeStatus: exchange.status,
					}),
				{
					attempts: this.fulfilAttempts,
					baseMs: this.retryBaseMs,
					maxMs: this.retryMaxMs,
					onRetry: (error, n, delay) =>
						this.log.warn(
							{ ...ctx, attempt: n, delay, err: error },
							"fulfil retry"
						),
					shouldRetry: isRetryable,
					sleep: this.sleep,
				}
			);
			audit(this.log, "offer.fulfilled", {
				...ctx,
				count: assetIds.length,
				duplicate: res.duplicate,
				item: want.item,
				tradeId: exchange.tradeId,
			});
			this.late.forget(offerId);
			this.cooldown.set(offerId, Number.POSITIVE_INFINITY);
			return "fulfilled";
		} catch (error) {
			if (isRetryable(error)) {
				this.log.error(
					{ ...ctx, err: error },
					"fulfil failed; reconciliation will retry"
				);
				return "pending";
			}
			// 4xx: needs a human (items received but order not fulfillable).
			this.alarm("offer.fulfil_rejected", {
				...ctx,
				code: (error as BackendError).code,
			});
			return "error";
		}
	}

	/** Steam holds the accepted trade: the backend tells the player, nothing is paid yet. */
	async markEscrow(offerId: string, orderId: string): Promise<void> {
		const ctx = { orderId, tradeOfferId: offerId };
		this.late.pause(offerId);
		audit(this.log, "offer.in_escrow", ctx);
		await this.backend.markEscrow?.(ctx).catch((error: unknown) => {
			this.log.warn({ ...ctx, err: error }, "escrow report failed");
		});
	}

	/** Credit waits until every received item is in the bot's backpack (#1253). */
	private async inBackpack(
		assetIds: string[],
		ctx: { orderId: string; tradeOfferId: string }
	): Promise<boolean> {
		if (!this.steam.hasAssets) {
			return true;
		}
		const found = await this.steam
			.hasAssets(assetIds)
			.catch((error: unknown) => {
				this.log.warn({ ...ctx, err: error }, "backpack read failed");
				return false;
			});
		if (!found) {
			audit(this.log, "offer.not_in_backpack", {
				...ctx,
				reason: "NOT_IN_BACKPACK",
			});
		}
		return found;
	}
}
