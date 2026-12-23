// Gem withdrawals as Refined Metal. OFF unless PAYOUTS_ENABLED is set, and the
// backend has a switch and a start date of its own; with either one off nothing
// is claimed and no offer is ever created.
//
//   claim (one approved withdrawal) ─► send ─► record the offer id
//     ─► confirmed on the phone by staff ─► player told ─► accepted
//     ─► exchange Complete ─► settle
//
// Nothing is sent twice. The backend hands a withdrawal out once. When a send
// ends unclear, the bot looks for the offer by its text and otherwise leaves the
// withdrawal to staff; it never tries a second send. It also looks for an offer
// with the same text before it sends. Gems go back only when Steam shows a final
// state in which the metal never left. Offers that pay no withdrawal are taken
// back (./payout-leftovers).
import type { Logger } from "pino";

import { BackendError, isRetryable } from "./backend";
import { sleep as realSleep, retry } from "./backoff";
import { audit } from "./logger";
import type { OpenPayout, PayoutBackend, PayoutOrder } from "./payout-backend";
import { isOfferOf, LeftoverOffers } from "./payout-leftovers";
import type { AlertFn } from "./processor";
import type { PayoutSteam, SentOffer } from "./steam-payouts";
import { FAILED_STATES, stateName, tradeStatusName } from "./trade-wait";
import { OfferState, TRADE_ROLLED_BACK, TradeStatus } from "./validator";

/** An unrecorded offer not found on Steam after this long does not exist. */
const UNCLEAR_AFTER_MS = 10 * 60_000;
/** Offers nobody confirmed or accepted are taken back after this long. */
const OFFER_MAX_AGE_MS = 3 * 24 * 60 * 60_000;
/** Steam's clock and ours may differ by this much when looking for an offer. */
const CLOCK_SLACK_MS = 10 * 60_000;

/** Steam offer state → reason the backend keeps for a withdrawal that came back. */
const FAILED_REASON: Record<number, string> = {
	[OfferState.Canceled]: "CANCELED",
	[OfferState.CanceledBySecondFactor]: "NOT_CONFIRMED",
	[OfferState.Countered]: "COUNTERED",
	[OfferState.Declined]: "DECLINED",
	[OfferState.Expired]: "EXPIRED",
	[OfferState.InvalidItems]: "ITEMS_GONE",
};

/** An offer that exists on Steam, until the backend has it. */
interface UnrecordedOffer {
	assetIds: string[];
	payout: PayoutOrder;
	/** It waits for a confirmation on the phone: staff hear once it is recorded. */
	pending: boolean;
	tradeOfferId: string;
}

export interface PayoutSenderOptions {
	alert: AlertFn;
	backend: PayoutBackend;
	enabled: boolean;
	logger: Logger;
	now?: () => number;
	/** Called before each withdrawal is sent (the idle seat leaves the game server, #1332). */
	onWork?: () => void;
	retryBaseMs?: number;
	sleep?: (ms: number) => Promise<void>;
	steam: PayoutSteam;
}

export class PayoutSender {
	private readonly options: PayoutSenderOptions;
	private readonly log: Logger;
	private readonly now: () => number;
	private readonly steam: PayoutSteam;
	private readonly backend: PayoutBackend;
	/** Offers this bot sent for a withdrawal. */
	private readonly known = new Set<string>();
	private readonly leftovers: LeftoverOffers;
	/** By offer id. Recorded or refused first, before anything else happens. */
	private readonly unrecorded = new Map<string, UnrecordedOffer>();
	private running: Promise<void> | null = null;
	private stopped = false;

	constructor(options: PayoutSenderOptions) {
		this.options = options;
		this.log = options.logger;
		this.now = options.now ?? Date.now;
		this.steam = options.steam;
		this.backend = options.backend;
		this.leftovers = new LeftoverOffers({
			alert: options.alert,
			backend: options.backend,
			logger: options.logger,
			steam: options.steam,
		});
	}

	private alarm(event: string, fields: Record<string, unknown>): void {
		audit(this.log, event, { ...fields, alert: true });
		this.options.alert(event, fields);
	}

	private isStopped(): boolean {
		return this.stopped;
	}

	private withRetry<T>(fn: () => Promise<T>): Promise<T> {
		return retry(fn, {
			attempts: 4,
			baseMs: this.options.retryBaseMs ?? 2000,
			maxMs: 15_000,
			shouldRetry: isRetryable,
			...(this.options.sleep ? { sleep: this.options.sleep } : {}),
		});
	}

	async stop(timeoutMs = 20_000): Promise<void> {
		this.stopped = true;
		await Promise.race([this.running, realSleep(timeoutMs)]);
	}

	/** Finish what is open, then send at most one new withdrawal. Never throws. */
	tick(): Promise<void> {
		if (this.isStopped()) {
			return Promise.resolve();
		}
		this.running ??= this.run()
			.catch((error: unknown) => {
				this.log.warn({ err: error }, "withdrawals not checked");
			})
			.finally(() => {
				this.running = null;
			});
		return this.running;
	}

	/**
	 * Whether an offer sent from the bot's account belongs to a withdrawal. While
	 * the switch is off none does: every sent offer is then an intruder's.
	 */
	async owns(offerId: string): Promise<boolean> {
		if (!this.options.enabled) {
			return false;
		}
		await this.running; // it may be the offer that is being sent right now
		if (this.known.has(offerId)) {
			return true;
		}
		try {
			const open = await this.withRetry(() => this.backend.openPayouts());
			if (open.some((p) => p.tradeOfferId === offerId)) {
				this.known.add(offerId);
				return true;
			}
			// Sent right before a crash, so never recorded: the offer says which one.
			const offer = await this.steam.sentOffer(offerId);
			return open.some((p) => p.state === "sending" && isOfferOf(offer, p));
		} catch (error) {
			this.log.error({ err: error, offerId }, "sent offer not verified");
			return false;
		}
	}

	/**
	 * Whether the bot made this offer itself and is taking it back. Also while
	 * the switch is off: an offer from before is still closed.
	 */
	async cancelling(offerId: string): Promise<boolean> {
		await this.running;
		return this.leftovers.ours(offerId);
	}

	private async run(): Promise<void> {
		await this.leftovers.run();
		await this.recordWaiting();
		const open = await this.backend.openPayouts();
		for (const payout of open) {
			if (this.isStopped()) {
				return;
			}
			const ctx = {
				orderId: payout.orderId,
				tradeOfferId: payout.tradeOfferId,
			};
			try {
				if (payout.tradeOfferId) {
					// biome-ignore lint/performance/noAwaitInLoops: one offer at a time (Steam rate limits)
					await this.follow(payout, payout.tradeOfferId);
				} else {
					await this.recover(payout);
				}
			} catch (error) {
				this.log.warn({ ...ctx, err: error }, "withdrawal check failed");
			}
		}
		const busy =
			this.unrecorded.size > 0 || open.some((p) => p.state === "sending");
		if (this.options.enabled && !busy && !this.isStopped()) {
			// Read the metal first: while Steam is down nothing is claimed.
			const free = await this.steam.freeRefined();
			const payout = await this.backend.claimPayout();
			if (payout) {
				await this.send(payout, free);
			}
		}
	}

	/* --------------------------------- send -------------------------------- */

	private async release(orderId: string, reason: string): Promise<void> {
		await this.withRetry(() => this.backend.releasePayout({ orderId, reason }));
		this.alarm("payout.released", { orderId, reason });
	}

	/** Offers with the text of a withdrawal, from the day it was ordered. */
	private findOffers(payout: PayoutOrder): Promise<SentOffer[]> {
		const since = Date.parse(payout.since) || CLOCK_SLACK_MS;
		return this.steam.findSent(payout.message, since - CLOCK_SLACK_MS);
	}

	/** Staff get the withdrawal with every offer found; the open ones are cancelled. */
	private async releaseOffers(
		payout: PayoutOrder,
		offers: SentOffer[],
		reason: string
	): Promise<void> {
		const { orderId } = payout;
		const offerIds = offers.map((o) => o.id);
		await this.withRetry(() =>
			this.backend.releasePayout({ offerIds, orderId, reason })
		);
		this.alarm("payout.released", { offerIds, orderId, reason });
		for (const offer of offers) {
			this.known.delete(offer.id);
			this.leftovers.add({
				offerId: offer.id,
				order: payout,
				ours: isOfferOf(offer, payout),
				reason,
				reported: true,
			});
		}
		await this.leftovers.run();
	}

	/** The server's last word before the offer; no answer counts as no. */
	private async isReady(orderId: string): Promise<boolean> {
		try {
			return await this.withRetry(() => this.backend.payoutReady({ orderId }));
		} catch (error) {
			this.log.warn({ err: error, orderId }, "withdrawal not confirmed");
			return false;
		}
	}

	private async send(payout: PayoutOrder, free: string[]): Promise<void> {
		const { orderId, refined, steamId, token } = payout;
		this.options.onWork?.();
		let earlier: SentOffer[];
		try {
			earlier = await this.findOffers(payout);
		} catch (error) {
			this.log.warn({ err: error, orderId }, "earlier offers not checked");
			await this.release(orderId, "NOT_PREPARED");
			return;
		}
		if (earlier.length > 0) {
			await this.releaseOffers(payout, earlier, "OFFER_EXISTS");
			return;
		}
		try {
			const escrow = await this.steam.escrowDays({ steamId, token });
			if (escrow.them > 0 || escrow.me > 0) {
				// The player's own trade hold gives the gems back; the bot's is for staff.
				await this.release(orderId, escrow.them > 0 ? "ESCROW" : "BOT_ESCROW");
				return;
			}
		} catch (error) {
			// No offer exists yet, but why Steam refused is for staff to see.
			this.log.warn({ err: error, orderId }, "withdrawal not prepared");
			await this.release(orderId, "NOT_PREPARED");
			return;
		}
		const assetIds = free.slice(0, refined);
		if (assetIds.length < refined) {
			await this.release(orderId, "NO_METAL");
			return;
		}
		if (!(await this.isReady(orderId))) {
			await this.release(orderId, "NOT_PREPARED");
			return;
		}
		let sent: { offerId: string; status: "pending" | "sent" };
		try {
			sent = await this.steam.sendRefined({
				assetIds,
				message: payout.message,
				steamId,
				token,
			});
		} catch (error) {
			// It may exist all the same: recover() looks for it, nothing is resent.
			this.alarm("payout.send_unclear", {
				message: (error as Error).message,
				orderId,
			});
			return;
		}
		audit(this.log, "payout.sent", {
			orderId,
			refined,
			status: sent.status,
			tradeOfferId: sent.offerId,
		});
		await this.record({
			assetIds,
			payout,
			pending: sent.status === "pending",
			tradeOfferId: sent.offerId,
		});
	}

	/**
	 * Tell the backend which offer pays the withdrawal. One it refuses is no
	 * withdrawal any more: it is reported and cancelled until it is closed. One
	 * it does not answer for stays in `unrecorded` for the next look.
	 */
	private async record(sent: UnrecordedOffer): Promise<void> {
		const { assetIds, payout, tradeOfferId } = sent;
		const { orderId } = payout;
		this.known.add(tradeOfferId);
		this.unrecorded.set(tradeOfferId, sent);
		try {
			await this.withRetry(() =>
				this.backend.payoutSent({ assetIds, orderId, tradeOfferId })
			);
			this.recorded(tradeOfferId);
		} catch (error) {
			if (isRetryable(error)) {
				throw error;
			}
			this.alarm("payout.refused", {
				code: error instanceof BackendError ? error.code : undefined,
				orderId,
				tradeOfferId,
			});
			this.known.delete(tradeOfferId);
			this.leftovers.add({
				offerId: tradeOfferId,
				order: payout,
				ours: true,
				reason: "OFFER_REFUSED",
				reported: false,
			});
			this.unrecorded.delete(tradeOfferId);
			await this.leftovers.run();
		}
	}

	/** The backend has this offer. */
	private recorded(tradeOfferId: string): void {
		const sent = this.unrecorded.get(tradeOfferId);
		this.unrecorded.delete(tradeOfferId);
		if (sent?.pending) {
			const { orderId, refined } = sent.payout;
			this.alarm("payout.needs_confirmation", {
				orderId,
				refined,
				tradeOfferId,
			});
		}
	}

	/** Offers the backend did not answer for yet, by the id the bot has. */
	private async recordWaiting(): Promise<void> {
		for (const sent of this.unrecorded.values()) {
			try {
				// biome-ignore lint/performance/noAwaitInLoops: one offer at a time
				await this.record(sent);
			} catch (error) {
				const { tradeOfferId } = sent;
				this.log.warn({ err: error, tradeOfferId }, "offer not recorded yet");
			}
		}
	}

	/* -------------------------------- finish ------------------------------- */

	/** Claimed, but no offer id was recorded: did the send go through? */
	private async recover(payout: OpenPayout): Promise<void> {
		const { orderId } = payout;
		const waiting = [...this.unrecorded.values()];
		if (waiting.some((s) => s.payout.orderId === orderId)) {
			return; // it did, and the bot has the id: recordWaiting() goes on with it
		}
		const claimedAt = payout.claimedAt ? Date.parse(payout.claimedAt) : 0;
		const found = await this.findOffers(payout);
		const [offer] = found;
		if (offer && found.length === 1 && isOfferOf(offer, payout)) {
			await this.record({
				assetIds: offer.itemsToGive.map((i) => i.assetid),
				payout,
				pending: false,
				tradeOfferId: offer.id,
			});
			return;
		}
		if (offer) {
			this.alarm("payout.offer_mismatch", {
				offers: found.map((o) => o.id),
				orderId,
			});
			await this.releaseOffers(payout, found, "OFFER_MISMATCH");
			return;
		}
		if (this.now() - claimedAt > UNCLEAR_AFTER_MS) {
			await this.release(orderId, "SEND_UNCLEAR");
		}
	}

	private async follow(
		payout: OpenPayout,
		tradeOfferId: string
	): Promise<void> {
		const { orderId } = payout;
		this.known.add(tradeOfferId);
		this.recorded(tradeOfferId); // also when only the backend's answer was lost
		const offer = await this.steam.sentOffer(tradeOfferId);
		if (offer.state === OfferState.Accepted) {
			await this.settleTrade(orderId, tradeOfferId);
			return;
		}
		const reason = FAILED_REASON[offer.state];
		if (reason) {
			await this.backend.settlePayout({
				orderId,
				reason,
				result: "failed",
				tradeOfferId,
			});
			audit(this.log, "payout.returned", { orderId, reason, tradeOfferId });
			return;
		}
		if (FAILED_STATES.has(offer.state)) {
			this.log.warn(
				{ orderId, state: stateName(offer.state) },
				"withdrawal offer has no clear end"
			);
			await this.release(orderId, "OFFER_INVALID");
			return;
		}
		if (offer.state === OfferState.InEscrow) {
			return; // the metal is on its way, Steam holds it
		}
		if (
			offer.createdAt !== null &&
			this.now() - offer.createdAt > OFFER_MAX_AGE_MS
		) {
			// Settled on a later look, once Steam shows the cancelled state.
			await this.steam.cancelSentOffer(tradeOfferId);
			audit(this.log, "payout.cancelled", { orderId, tradeOfferId });
			return;
		}
		if (offer.state === OfferState.Active && !payout.active) {
			await this.backend.payoutActive({ orderId, tradeOfferId });
		}
	}

	private async settleTrade(
		orderId: string,
		tradeOfferId: string
	): Promise<void> {
		const { status, tradeId } = await this.steam.sentExchange(tradeOfferId);
		if (status === TradeStatus.Complete) {
			await this.backend.settlePayout({
				orderId,
				result: "delivered",
				tradeId,
				tradeOfferId,
				tradeStatus: status,
			});
			audit(this.log, "payout.delivered", { orderId, tradeId, tradeOfferId });
			return;
		}
		if (TRADE_ROLLED_BACK.has(status)) {
			this.log.warn(
				{ orderId, tradeStatus: tradeStatusName(status) },
				"withdrawal trade failed"
			);
			await this.release(orderId, "TRADE_FAILED");
		}
	}
}
