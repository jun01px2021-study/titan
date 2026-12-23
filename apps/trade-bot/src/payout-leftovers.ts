// Offers that carry the text of a withdrawal but do not pay it: the backend
// refused them, or they turned up next to the order. Each one is reported to
// the backend (staff see it on the order), cancelled while it is open, and
// looked at again on every tick until Steam shows that it is closed.
import type { Logger } from "pino";

import { BackendError, isRetryable } from "./backend";
import { audit } from "./logger";
import type { LeftoverOffer, PayoutBackend } from "./payout-backend";
import type { AlertFn } from "./processor";
import type { PayoutSteam, SentOffer } from "./steam-payouts";
import { stateName } from "./trade-wait";
import {
	isRefinedItem,
	KEY_APPID,
	KEY_CONTEXTID,
	type OfferItem,
	OfferState,
} from "./validator";

type LeftoverOrder = Omit<LeftoverOffer, "tradeOfferId">;

/** These very assets and no other; Steam may list them in another order. */
function areItemsOf(
	given: OfferItem[],
	items: NonNullable<LeftoverOrder["items"]>
): boolean {
	const ids = new Set(
		given
			.filter((i) => i.appid === KEY_APPID && i.contextid === KEY_CONTEXTID)
			.map((i) => i.assetid)
	);
	return (
		given.length === items.length &&
		ids.size === items.length &&
		items.every((i) => ids.has(i.assetId))
	);
}

/** Exactly what this withdrawal gives, for its player, for nothing in return. */
export const isOfferOf = (offer: SentOffer, order: LeftoverOrder): boolean =>
	offer.message === order.message &&
	offer.partner === order.steamId &&
	offer.itemsToReceive === 0 &&
	(order.items?.length
		? order.refined === 0 && areItemsOf(offer.itemsToGive, order.items)
		: offer.itemsToGive.length === order.refined &&
			offer.itemsToGive.every(isRefinedItem));

interface Entry {
	done: boolean;
	escrowTold: boolean;
	order: LeftoverOrder;
	/** This bot made it; unknown until Steam was asked. */
	ours: boolean | undefined;
	reason: string;
	reported: boolean;
}

export interface LeftoverInput {
	offerId: string;
	order: LeftoverOrder;
	ours: boolean;
	reason: string;
	/** The backend has the offer id already. */
	reported: boolean;
}

export class LeftoverOffers {
	private readonly alert: AlertFn;
	private readonly backend: PayoutBackend;
	private readonly entries = new Map<string, Entry>();
	/** What the backend listed after the start; null until it answered. */
	private listed: LeftoverOffer[] | null = null;
	private readonly log: Logger;
	private readonly steam: PayoutSteam;

	constructor(options: {
		alert: AlertFn;
		backend: PayoutBackend;
		logger: Logger;
		steam: PayoutSteam;
	}) {
		this.alert = options.alert;
		this.backend = options.backend;
		this.log = options.logger;
		this.steam = options.steam;
	}

	add(input: LeftoverInput): void {
		this.entries.set(input.offerId, {
			done: false,
			escrowTold: false,
			order: input.order,
			ours: input.ours,
			reason: input.reason,
			reported: input.reported,
		});
	}

	/** Whether this offer is one that the bot made itself and is taking back. */
	async ours(offerId: string): Promise<boolean> {
		try {
			await this.load();
			const entry = this.entries.get(offerId);
			if (!entry) {
				return false;
			}
			entry.ours ??= isOfferOf(
				await this.steam.sentOffer(offerId),
				entry.order
			);
			return entry.ours;
		} catch (error) {
			this.log.error({ err: error, offerId }, "sent offer not verified");
			return false;
		}
	}

	/** Report and close what is still open. Never throws. */
	async run(): Promise<void> {
		try {
			await this.load();
		} catch (error) {
			this.log.warn({ err: error }, "leftover offers not loaded");
		}
		for (const [offerId, entry] of this.entries) {
			// biome-ignore lint/performance/noAwaitInLoops: one offer at a time (Steam rate limits)
			await this.report(offerId, entry);
			await this.close(offerId, entry);
		}
	}

	private alarm(event: string, fields: Record<string, unknown>): void {
		audit(this.log, event, { ...fields, alert: true });
		this.alert(event, fields);
	}

	/** Once after a start: the ones an earlier run did not finish. */
	private async load(): Promise<void> {
		if (this.listed) {
			return;
		}
		this.listed = await this.backend.leftoverOffers();
		for (const { tradeOfferId, ...order } of this.listed) {
			if (!this.entries.has(tradeOfferId)) {
				this.entries.set(tradeOfferId, {
					done: false,
					escrowTold: false,
					order,
					ours: undefined,
					reason: "",
					reported: true,
				});
			}
		}
	}

	private async report(offerId: string, entry: Entry): Promise<void> {
		if (entry.reported) {
			return;
		}
		const { orderId } = entry.order;
		try {
			await this.backend.releasePayout({
				offerIds: [offerId],
				orderId,
				reason: entry.reason,
			});
			entry.reported = true;
		} catch (error) {
			if (isRetryable(error)) {
				this.log.warn({ err: error, offerId, orderId }, "offer not reported");
				return; // on the next tick
			}
			entry.reported = true;
			this.alarm("payout.offer_not_recorded", {
				code: error instanceof BackendError ? error.code : undefined,
				orderId,
				tradeOfferId: offerId,
			});
		}
	}

	private async close(offerId: string, entry: Entry): Promise<void> {
		if (entry.done) {
			return;
		}
		const fields = { orderId: entry.order.orderId, tradeOfferId: offerId };
		try {
			const { state } = await this.steam.sentOffer(offerId);
			if (
				state === OfferState.Active ||
				state === OfferState.CreatedNeedsConfirmation
			) {
				// Not done yet: the next look has to show that it is closed.
				await this.steam.cancelSentOffer(offerId);
				audit(this.log, "payout.cancelled", fields);
				return;
			}
			if (state === OfferState.InEscrow) {
				if (!entry.escrowTold) {
					entry.escrowTold = true;
					this.alarm("payout.leftover_in_escrow", fields);
				}
				return;
			}
			entry.done = true;
			if (state === OfferState.Accepted) {
				this.alarm("payout.leftover_accepted", fields);
				return;
			}
			audit(this.log, "payout.leftover_closed", {
				...fields,
				state: stateName(state),
			});
		} catch (error) {
			this.log.warn({ ...fields, err: error }, "offer not cancelled yet");
		}
	}
}
