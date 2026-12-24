// Offer processing state machine (Steam-library agnostic; driven by the real
// Steam adapter in production and by a fake in tests):
//
//   newOffer / poll sweep ─► backend processed-record check (idempotency)
//     ─► precheck (gives nothing, only tradable keys or refined, code in message)
//        └─ no code ─► donations.ts (the backend decides: gift or decline)
//     ─► backend match (partner + code) ─► exact item and count ─► escrow check
//     ─► backend claim (persists the offer id before accepting)
//     ─► accept (never confirmed: a confirmation request is an anomaly → cancel)
//     ─► wait for Accepted AND the exchange (GetTradeStatus) to be Complete
//        (InEscrow: the backend tells the player; failed: released with the state's reason)
//     ─► the received (new) asset ids are in the bot's backpack (else retry later)
//     ─► backend fulfil with them and offerState Accepted (retried with backoff)
//   reconcile(): accepted/held-but-unfulfilled orders are re-checked on startup and periodically.
//   verifyPayments(): fulfilled trades are re-checked daily for 30 days (Steam rollbacks).
import type { Logger } from "pino";

import {
	type Backend,
	BackendError,
	type DeclinePayload,
	type DeclineResult,
	isRetryable,
	type MatchResult,
} from "./backend";
import { sleep as realSleep, retry } from "./backoff";
import { type DonationOutcome, Donations } from "./donations";
import { audit } from "./logger";
import type { PaidOrder } from "./order-offer-backend";
import {
	FAILED_STATES,
	failedReasonOf,
	type SteamPort,
	stateName,
	type TradeExchange,
	type TradeWaitDeps,
	waitForTrade,
} from "./trade-wait";
import {
	type BotItem,
	botItemOf,
	checkEscrow,
	checkOrder,
	type Decision,
	type EscrowPolicy,
	type OfferItem,
	type OfferSnapshot,
	OfferState,
	precheckOffer,
} from "./validator";
import { verifyPayments } from "./verify-payments";

export type { SteamPort, TradeExchange } from "./trade-wait";

/** What an order must be paid with. */
interface Want {
	count: number;
	item: BotItem;
}

/** Page-worthy events (also logged as audit lines). */
export type AlertFn = (event: string, fields: Record<string, unknown>) => void;

export interface ProcessorOptions {
	/** Max time to wait for an accepted offer to reach Accepted + Complete. */
	acceptWaitMs?: number;
	alert?: AlertFn;
	backend: Backend;
	escrowPolicy: EscrowPolicy;
	fulfilAttempts?: number;
	logger: Logger;
	now?: () => number;
	/** Base delay for retries (tests use tiny values). */
	retryBaseMs?: number;
	retryMaxMs?: number;
	sleep?: (ms: number) => Promise<void>;
	steam: SteamPort;
}

export type Outcome =
	| DonationOutcome
	| "declined"
	| "held"
	| "retry"
	| "fulfilled";

const describeItem = (i: OfferItem): string =>
	`${i.appid}/${i.contextid} ${i.market_hash_name ?? "?"}`;

export class OfferProcessor {
	private readonly backend: Backend;
	private readonly steam: SteamPort;
	private readonly log: Logger;
	private readonly policy: EscrowPolicy;
	private readonly sleep: (ms: number) => Promise<void>;
	private readonly now: () => number;
	private readonly acceptWaitMs: number;
	private readonly fulfilAttempts: number;
	private readonly retryBaseMs: number;
	private readonly retryMaxMs: number;
	private readonly alertFn: AlertFn;
	private readonly donations: Donations;
	private readonly tradeWait: TradeWaitDeps;
	/** Offers currently being processed (newOffer + poll sweep can race). */
	private readonly inflight = new Map<string, Promise<Outcome>>();
	/** Offers to skip until the given time (retry-later decisions, finished offers). */
	private readonly cooldown = new Map<string, number>();
	private stopped = false;

	/** Read through a method: `stopped` changes while async work is in flight. */
	private isStopped(): boolean {
		return this.stopped;
	}
	private reconciling: Promise<void> | null = null;

	constructor(options: ProcessorOptions) {
		this.backend = options.backend;
		this.steam = options.steam;
		this.log = options.logger;
		this.policy = options.escrowPolicy;
		this.sleep = options.sleep ?? ((ms) => realSleep(ms));
		this.now = options.now ?? Date.now;
		this.acceptWaitMs = options.acceptWaitMs ?? 5 * 60_000;
		this.fulfilAttempts = options.fulfilAttempts ?? 8;
		this.retryBaseMs = options.retryBaseMs ?? 2000;
		this.retryMaxMs = options.retryMaxMs ?? 5 * 60_000;
		this.alertFn =
			options.alert ??
			(() => {
				// no alert sink configured: audit log only
			});
		this.tradeWait = {
			isStopped: () => this.stopped,
			log: this.log,
			now: this.now,
			retryBaseMs: this.retryBaseMs,
			sleep: this.sleep,
			steam: this.steam,
		};
		this.donations = new Donations({
			...this.tradeWait,
			acceptWaitMs: this.acceptWaitMs,
			alarm: (event, fields) => this.alarm(event, fields),
			attempts: this.fulfilAttempts,
			backend: this.backend,
			retryMaxMs: this.retryMaxMs,
			steam: this.steam,
		});
	}

	/** Audit line + alert sink (page a human). */
	private alarm(event: string, fields: Record<string, unknown>): void {
		audit(this.log, event, { ...fields, alert: true });
		this.alertFn(event, fields);
	}

	/** Stop taking new offers; resolves when in-flight work is done (or timeout). */
	async stop(timeoutMs = 20_000): Promise<void> {
		this.stopped = true;
		const pending = [...this.inflight.values()];
		if (this.reconciling) {
			pending.push(this.reconciling.then(() => "ignored" as const));
		}
		await Promise.race([Promise.allSettled(pending), realSleep(timeoutMs)]);
	}

	get busy(): number {
		return this.inflight.size;
	}

	/** Entry point for newOffer events and poll sweeps. Never throws. */
	handle(offer: OfferSnapshot): Promise<Outcome> {
		const existing = this.inflight.get(offer.id);
		if (existing) {
			return existing;
		}
		if (this.isStopped()) {
			return Promise.resolve("ignored");
		}
		const until = this.cooldown.get(offer.id);
		if (until && until > this.now()) {
			return Promise.resolve("ignored");
		}
		const run = this.process(offer)
			.catch((error: unknown) => {
				this.log.error(
					{ err: error, tradeOfferId: offer.id },
					"offer processing failed"
				);
				this.cooldown.set(offer.id, this.now() + 60_000);
				return "error" as const;
			})
			.finally(() => this.inflight.delete(offer.id));
		this.inflight.set(offer.id, run);
		return run;
	}

	/** Our own offer was accepted and its order claimed (order-offers.ts): wait and pay. Never throws. */
	async payAccepted(order: PaidOrder): Promise<void> {
		const { count, give: item, orderId, tradeOfferId } = order;
		if (this.isStopped() || this.inflight.has(tradeOfferId)) {
			return; // reconcile() finds it again
		}
		await this.track(tradeOfferId, () =>
			this.awaitAndFulfil(tradeOfferId, orderId, { count, item })
		).catch((error: unknown) => {
			this.log.error({ err: error, tradeOfferId }, "own offer not paid yet");
		});
	}

	/** Poll sweep over active received offers (catches offers whose newOffer was missed). */
	async sweep(offers: OfferSnapshot[]): Promise<void> {
		for (const offer of offers) {
			if (offer.state === OfferState.Active && !offer.isOurOffer) {
				// biome-ignore lint/performance/noAwaitInLoops: one offer at a time (Steam rate limits)
				await this.handle(offer);
			}
		}
	}

	private async process(offer: OfferSnapshot): Promise<Outcome> {
		const ctx = { partner: offer.partner, tradeOfferId: offer.id };
		if (offer.isOurOffer) {
			this.log.debug(ctx, "ignoring offer sent by the bot");
			return "ignored";
		}
		if (offer.state !== OfferState.Active) {
			return "ignored";
		}
		// Idempotency: the backend remembers every offer we decided on.
		const record = await this.backend.offer(offer.id);
		if (record) {
			return this.resume(offer, record.state, record.orderId);
		}

		const pre = precheckOffer(offer, this.now());
		if (!pre.ok && pre.decision.action === "donation") {
			return this.donation(offer);
		}
		if (!pre.ok) {
			// No order id yet: the backend finds the payer's order by code / open order.
			return this.apply(offer, pre.decision, undefined, pre.codes[0]);
		}

		let match: MatchResult = { ok: false, reason: "ORDER_NOT_FOUND" };
		let [matchedCode] = pre.codes;
		for (const code of pre.codes) {
			// biome-ignore lint/performance/noAwaitInLoops: stop at the first match
			match = await this.backend.match(offer.partner, code);
			matchedCode = code;
			if (match.ok || match.reason !== "ORDER_NOT_FOUND") {
				break;
			}
		}
		const orderDecision = checkOrder(offer, pre, { match });
		if (orderDecision) {
			return this.apply(
				offer,
				orderDecision,
				match.ok ? match.order.id : match.orderId,
				matchedCode
			);
		}
		if (!match.ok) {
			return this.apply(offer, {
				action: "decline",
				reason: "ORDER_NOT_FOUND",
			});
		}
		const orderId = match.order.id;

		const escrow = await this.steam.getEscrowDays(offer.id);
		const escrowDecision = checkEscrow(escrow, this.policy);
		if (escrowDecision) {
			return this.apply(offer, escrowDecision, orderId, matchedCode);
		}

		try {
			await this.backend.claim({
				orderId,
				partner: offer.partner,
				tradeOfferId: offer.id,
			});
		} catch (error) {
			if (error instanceof BackendError && error.status === 409) {
				return this.apply(
					offer,
					{
						action: "decline",
						detail: error.code,
						reason: "ORDER_NOT_PENDING",
					},
					orderId,
					matchedCode
				);
			}
			throw error;
		}
		audit(this.log, "offer.claimed", {
			...ctx,
			count: pre.assetIds.length,
			item: pre.item,
			orderId,
		});
		return this.acceptAndComplete(offer, orderId, {
			count: pre.assetIds.length,
			item: pre.item,
		});
	}

	/** An offer that names no order: a gift, or a decline with the reason. */
	private async donation(offer: OfferSnapshot): Promise<Outcome> {
		const answer = await this.donations.decide(offer);
		if (answer.action === "decline") {
			return this.apply(offer, {
				action: "decline",
				reason: answer.reason ?? "ORDER_NOT_FOUND",
			});
		}
		const outcome =
			answer.action === "accept"
				? await this.donations.accept(offer)
				: "ignored";
		this.cooldown.set(offer.id, Number.POSITIVE_INFINITY);
		return outcome;
	}

	/** Offer already known to the backend (restart, duplicate event). */
	private async resume(
		offer: OfferSnapshot,
		state: string,
		orderId: string | null
	): Promise<Outcome> {
		const ctx = { orderId, state, tradeOfferId: offer.id };
		switch (state) {
			case "declined":
			case "released":
				// Our decline call may have failed last time (or staff closed the order): make sure it is gone.
				if (offer.state === OfferState.Active) {
					await this.steam.decline(offer.id);
					audit(this.log, "offer.redeclined", ctx);
				}
				this.cooldown.set(offer.id, Number.POSITIVE_INFINITY);
				return "declined";
			case "claimed": {
				if (!orderId) {
					return this.donation(offer); // a gift, recorded before it was accepted
				}
				// Re-validate before accepting after a restart (nothing must have changed).
				const pre = precheckOffer(offer, this.now());
				if (!pre.ok) {
					this.log.warn(
						{ ...ctx, decision: pre.decision },
						"claimed offer no longer valid"
					);
					if (pre.decision.action === "decline") {
						await this.steam.decline(offer.id);
						await this.backend.release({
							orderId,
							reason: pre.decision.reason,
							tradeOfferId: offer.id,
						});
						return "released";
					}
					return "retry";
				}
				return this.acceptAndComplete(offer, orderId, {
					count: pre.assetIds.length,
					item: pre.item,
				});
			}
			default:
				// held → staff review (reconcile follows it); fulfilled → done
				this.cooldown.set(offer.id, Number.POSITIVE_INFINITY);
				return "ignored";
		}
	}

	private async apply(
		offer: OfferSnapshot,
		decision: Decision,
		orderId?: string,
		code?: string
	): Promise<Outcome> {
		const ctx = { partner: offer.partner, tradeOfferId: offer.id };
		switch (decision.action) {
			case "ignore":
				return "ignored";
			case "retry":
				this.log.warn({ ...ctx, reason: decision.reason }, "offer retry later");
				this.cooldown.set(offer.id, this.now() + 60_000);
				return "retry";
			case "accept":
			case "donation":
				// both are handled in process(); never here
				return "ignored";
			case "hold":
				return this.hold(offer, decision, orderId, code);
			default: {
				// Record first (persisted processed id), then decline on Steam.
				await this.report(offer, decision.reason, orderId, code);
				return this.declineOnSteam(
					offer,
					decision.reason,
					decision.detail,
					orderId
				);
			}
		}
	}

	private async declineOnSteam(
		offer: OfferSnapshot,
		reason: string,
		detail: string | undefined,
		orderId: string | undefined
	): Promise<Outcome> {
		await this.steam.decline(offer.id);
		audit(this.log, "offer.declined", {
			detail,
			orderId,
			partner: offer.partner,
			reason,
			tradeOfferId: offer.id,
		});
		this.cooldown.set(offer.id, Number.POSITIVE_INFINITY);
		return "declined";
	}

	/**
	 * ESCROW_POLICY=hold: the backend holds the order for this offer (no other
	 * offer can pay it) before the offer is left open for staff. If the hold
	 * cannot be recorded the offer is retried; if the order cannot be held the
	 * offer is declined.
	 */
	private async hold(
		offer: OfferSnapshot,
		decision: Extract<Decision, { action: "hold" }>,
		orderId: string | undefined,
		code: string | undefined
	): Promise<Outcome> {
		const ctx = { partner: offer.partner, tradeOfferId: offer.id };
		let result: DeclineResult;
		try {
			result = await retry(
				() =>
					this.backend.declined(
						this.payload(offer, decision.reason, orderId, code, "held")
					),
				{
					attempts: 3,
					baseMs: this.retryBaseMs,
					maxMs: this.retryMaxMs,
					shouldRetry: isRetryable,
					sleep: this.sleep,
				}
			);
		} catch (error) {
			this.log.warn({ ...ctx, err: error }, "hold not recorded; retry later");
			this.cooldown.set(offer.id, this.now() + 60_000);
			return "retry";
		}
		if (result.state === "declined") {
			return this.declineOnSteam(
				offer,
				"ORDER_NOT_PENDING",
				"hold refused",
				orderId
			);
		}
		this.alarm("offer.held", {
			...ctx,
			detail: decision.detail,
			orderId,
			reason: decision.reason,
		});
		this.cooldown.set(offer.id, Number.POSITIVE_INFINITY);
		return "held";
	}

	private payload(
		offer: OfferSnapshot,
		reason: string,
		orderId: string | undefined,
		code: string | undefined,
		state: "declined" | "held"
	): DeclinePayload {
		return {
			itemsToGive: offer.itemsToGive.length,
			itemsToReceive: offer.itemsToReceive.length,
			partner: offer.partner,
			reason,
			state,
			tradeOfferId: offer.id,
			...(orderId ? { orderId } : {}),
			...(code && !orderId ? { code } : {}),
		};
	}

	private async report(
		offer: OfferSnapshot,
		reason: string,
		orderId: string | undefined,
		code: string | undefined
	): Promise<void> {
		try {
			await retry(
				() =>
					this.backend.declined(
						this.payload(offer, reason, orderId, code, "declined")
					),
				{
					attempts: 3,
					baseMs: this.retryBaseMs,
					maxMs: this.retryMaxMs,
					shouldRetry: isRetryable,
					sleep: this.sleep,
				}
			);
		} catch (error) {
			// Declining is always safe even if the audit call failed.
			this.log.warn(
				{ err: error, tradeOfferId: offer.id },
				"decline audit failed"
			);
		}
	}

	private async acceptAndComplete(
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

	private async release(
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
		this.cooldown.set(offerId, Number.POSITIVE_INFINITY);
		return "released";
	}

	/**
	 * Wait for the offer to be Accepted and its exchange to be Complete, then
	 * fulfil; release when the offer or the trade failed. An accepted offer
	 * alone is not payment: its trade can still fail or roll back.
	 */
	private async awaitAndFulfil(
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
	private async markEscrow(offerId: string, orderId: string): Promise<void> {
		const ctx = { orderId, tradeOfferId: offerId };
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

	/** Re-check every accepted/held-but-unfulfilled order (startup + periodic). */
	reconcile(): Promise<void> {
		if (this.reconciling) {
			return this.reconciling;
		}
		this.reconciling = this.runReconcile().finally(() => {
			this.reconciling = null;
		});
		return this.reconciling;
	}

	private async runReconcile(): Promise<void> {
		await this.reconcileOrders();
		await this.donations.reconcile({
			active: (offer) => {
				this.cooldown.delete(offer.id); // stopped between the record and the accept
				return this.handle(offer);
			},
			isBusy: (id) => this.inflight.has(id),
		});
	}

	private async reconcileOrders(): Promise<void> {
		const orders = await this.backend.unfulfilled();
		if (orders.length) {
			this.log.info({ count: orders.length }, "reconciling unfulfilled orders");
		}
		for (const order of orders) {
			if (this.isStopped()) {
				return;
			}
			const ctx = {
				orderId: order.id,
				status: order.status,
				tradeOfferId: order.tradeOfferId,
			};
			if (this.inflight.has(order.tradeOfferId)) {
				continue;
			}
			try {
				// biome-ignore lint/performance/noAwaitInLoops: one offer at a time (Steam rate limits)
				const offer = await this.steam.getOffer(order.tradeOfferId);
				if (offer.state === OfferState.Accepted) {
					// Staff accepted a held offer, or the bot crashed after accepting.
					await this.track(order.tradeOfferId, () =>
						this.awaitAndFulfil(
							order.tradeOfferId,
							order.id,
							{ count: order.count, item: order.give },
							0
						)
					);
				} else if (offer.state === OfferState.Active) {
					if (order.status === "held") {
						continue; // waiting for staff (and any trade hold) — never auto-accepted
					}
					// crashed between claim and accept
					this.cooldown.delete(order.tradeOfferId);
					await this.handle(offer);
				} else if (offer.state === OfferState.InEscrow) {
					this.log.info(ctx, "offer still in escrow");
					await this.markEscrow(order.tradeOfferId, order.id);
				} else if (FAILED_STATES.has(offer.state)) {
					await this.release(
						order.tradeOfferId,
						order.id,
						failedReasonOf(offer.state),
						stateName(offer.state)
					);
				}
			} catch (error) {
				this.log.warn({ ...ctx, err: error }, "reconcile step failed");
			}
		}
	}

	/** Post-fulfil verification (Steam rollbacks and reversed offers): ./verify-payments.ts. */
	async verifyPayments(): Promise<void> {
		await verifyPayments({
			alarm: (event, fields) => this.alarm(event, fields),
			backend: this.backend,
			isStopped: () => this.stopped,
			log: this.log,
			steam: this.steam,
		});
	}

	private track(id: string, fn: () => Promise<Outcome>): Promise<Outcome> {
		const run = fn().finally(() => this.inflight.delete(id));
		this.inflight.set(id, run);
		return run;
	}
}
