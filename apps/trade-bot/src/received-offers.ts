// One offer somebody sent to the bot: the idempotency check, the checks, the
// match with an order, the claim, and every answer that takes no items for an
// order (decline, hold for staff, look again later, or a gift: donations.ts).
// A claimed order goes on in order-payment.ts.
import type { Logger } from "pino";

import {
	type Backend,
	BackendError,
	type DeclinePayload,
	type DeclineResult,
	isRetryable,
	type MatchResult,
} from "./backend";
import { retry } from "./backoff";
import type { Donations } from "./donations";
import { audit } from "./logger";
import type { OrderPayment } from "./order-payment";
import type { Outcome } from "./processor";
import type { SteamPort } from "./trade-wait";
import {
	checkEscrow,
	checkOrder,
	type Decision,
	type EscrowPolicy,
	type OfferSnapshot,
	OfferState,
	precheckOffer,
} from "./validator";

interface ReceivedOffersDeps {
	alarm: (event: string, fields: Record<string, unknown>) => void;
	backend: Pick<Backend, "claim" | "declined" | "match" | "offer" | "release">;
	/** Offers to skip until the given time (shared with the processor). */
	cooldown: Map<string, number>;
	donations: Donations;
	escrowPolicy: EscrowPolicy;
	log: Logger;
	now: () => number;
	payment: OrderPayment;
	retryBaseMs: number;
	retryMaxMs: number;
	sleep: (ms: number) => Promise<void>;
	steam: Pick<SteamPort, "decline" | "getEscrowDays">;
}

export class ReceivedOffers {
	private readonly alarm: ReceivedOffersDeps["alarm"];
	private readonly backend: ReceivedOffersDeps["backend"];
	private readonly cooldown: Map<string, number>;
	private readonly donations: Donations;
	private readonly log: Logger;
	private readonly now: () => number;
	private readonly payment: OrderPayment;
	private readonly policy: EscrowPolicy;
	private readonly retryBaseMs: number;
	private readonly retryMaxMs: number;
	private readonly sleep: (ms: number) => Promise<void>;
	private readonly steam: ReceivedOffersDeps["steam"];

	constructor(deps: ReceivedOffersDeps) {
		this.alarm = deps.alarm;
		this.backend = deps.backend;
		this.cooldown = deps.cooldown;
		this.donations = deps.donations;
		this.log = deps.log;
		this.now = deps.now;
		this.payment = deps.payment;
		this.policy = deps.escrowPolicy;
		this.retryBaseMs = deps.retryBaseMs;
		this.retryMaxMs = deps.retryMaxMs;
		this.sleep = deps.sleep;
		this.steam = deps.steam;
	}

	async process(offer: OfferSnapshot): Promise<Outcome> {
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
		return this.payment.acceptAndComplete(offer, orderId, {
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
				return this.payment.acceptAndComplete(offer, orderId, {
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
}
