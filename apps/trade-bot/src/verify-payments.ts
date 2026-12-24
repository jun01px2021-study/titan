// Post-fulfil verification (#1253): the backend lists fulfilled trades due
// for a re-check (daily, for 30 days). The bot reads the exchange's
// ETradeStatus and the offer's ETradeOfferState now; a rollback status, or an
// offer that turned InvalidItems, Countered or Canceled after it was
// accepted, makes the backend reverse the payment (and flag what the player
// had already spent for staff).
import type { Logger } from "pino";

import type { Backend } from "./backend";
import { type SteamPort, stateName, tradeStatusName } from "./trade-wait";

export interface VerifyDeps {
	alarm: (event: string, fields: Record<string, unknown>) => void;
	backend: Pick<Backend, "paymentsToVerify" | "verifyPayment">;
	isStopped: () => boolean;
	log: Logger;
	steam: Pick<SteamPort, "getExchange" | "getOffer">;
}

/**
 * Re-check every payment the backend says is due; one trade at a time. With an
 * `orderId`, the recent gem payments of the player who made that withdrawal.
 * True when Steam and the backend answered for all of them.
 */
export async function verifyPayments(
	deps: VerifyDeps,
	orderId?: string
): Promise<boolean> {
	const { backend, log, steam } = deps;
	const due = await backend.paymentsToVerify(orderId);
	let complete = true;
	for (const payment of due) {
		if (deps.isStopped()) {
			return false;
		}
		const { tradeOfferId } = payment;
		const ctx = { orderId: payment.orderId, tradeOfferId };
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one trade at a time (Steam rate limits)
			const exchange = await steam.getExchange(tradeOfferId);
			const offerState = await steam.getOffer(tradeOfferId).then(
				(offer) => offer.state,
				(error: unknown): undefined => {
					// The exchange status alone still catches every rollback.
					log.debug({ ...ctx, err: error }, "offer state unavailable");
				}
			);
			const res = await backend.verifyPayment({
				offerState,
				tradeOfferId,
				tradeStatus: exchange.status,
			});
			if (res.reversed) {
				deps.alarm("payment.reversed", {
					...ctx,
					offerState:
						offerState === undefined ? undefined : stateName(offerState),
					tradeStatus: tradeStatusName(exchange.status),
				});
			}
		} catch (error) {
			complete = false;
			log.warn({ ...ctx, err: error }, "payment verification failed");
		}
	}
	return complete;
}
