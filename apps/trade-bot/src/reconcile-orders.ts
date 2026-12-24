// The regular look at every order the backend still waits for: accepted or
// held, but without credit (after a restart, an outage or a trade hold). It
// also tells the late credit alarm which of them a player still waits for.
import type { Logger } from "pino";

import type { Backend, UnfulfilledOrder } from "./backend";
import type { LateCredit } from "./late-credit";
import {
	FAILED_STATES,
	failedReasonOf,
	type SteamPort,
	stateName,
} from "./trade-wait";
import { type OfferSnapshot, OfferState } from "./validator";

export interface OpenOrderDeps {
	/** An offer that was claimed but never accepted. */
	active: (offer: OfferSnapshot) => Promise<string>;
	backend: Pick<Backend, "unfulfilled">;
	/** The offer is accepted: pay it when its trade is complete. */
	fulfil: (order: UnfulfilledOrder) => Promise<string>;
	isBusy: (tradeOfferId: string) => boolean;
	isStopped: () => boolean;
	late: LateCredit;
	log: Logger;
	markEscrow: (tradeOfferId: string, orderId: string) => Promise<void>;
	release: (
		tradeOfferId: string,
		orderId: string,
		reason: string,
		why: string
	) => Promise<unknown>;
	steam: Pick<SteamPort, "getOffer">;
}

/** Outcomes after which nobody waits for this order's credit. */
const SETTLED = new Set(["declined", "fulfilled", "held", "released"]);

/** One look at an order. True: the player may still wait for the credit. */
async function look(
	deps: OpenOrderDeps,
	order: UnfulfilledOrder
): Promise<boolean> {
	const { id: orderId, status, tradeOfferId } = order;
	if (deps.isBusy(tradeOfferId)) {
		return status === "accepted";
	}
	const offer = await deps.steam.getOffer(tradeOfferId);
	if (offer.state === OfferState.Accepted) {
		// Staff accepted a held offer, or the bot crashed after accepting.
		return !SETTLED.has(await deps.fulfil(order));
	}
	if (offer.state === OfferState.Active) {
		if (status === "held") {
			return false; // waiting for staff (and any trade hold), never auto-accepted
		}
		return !SETTLED.has(await deps.active(offer)); // crashed between claim and accept
	}
	if (offer.state === OfferState.InEscrow) {
		deps.log.info({ orderId, status, tradeOfferId }, "offer still in escrow");
		await deps.markEscrow(tradeOfferId, orderId);
		return false;
	}
	if (FAILED_STATES.has(offer.state)) {
		await deps.release(
			tradeOfferId,
			orderId,
			failedReasonOf(offer.state),
			stateName(offer.state)
		);
		return false;
	}
	return true;
}

export async function reconcileOrders(deps: OpenOrderDeps): Promise<void> {
	const { late, log } = deps;
	const orders = await deps.backend.unfulfilled();
	if (orders.length > 0) {
		log.info({ count: orders.length }, "reconciling unfulfilled orders");
	}
	late.keepOnly(orders);
	for (const order of orders) {
		if (deps.isStopped()) {
			return;
		}
		// biome-ignore lint/performance/noAwaitInLoops: one offer at a time (Steam rate limits)
		const owed = await look(deps, order).catch((error: unknown) => {
			const { id: orderId, status, tradeOfferId } = order;
			log.warn(
				{ err: error, orderId, status, tradeOfferId },
				"reconcile step failed"
			);
			return true;
		});
		if (owed) {
			late.check(order);
		} else {
			late.clear(order);
		}
	}
}
