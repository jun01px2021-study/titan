// What the bot asks about a withdrawal besides its items: right before the
// offer is made, and again while the offer waits for the player. The server
// answers; here is only what the bot does when it says no, or nothing at all.
import type { Logger } from "pino";

import type { PayoutBackend } from "./payout-backend";
import type { AlertFn } from "./processor";
import type { PayoutSteam } from "./steam-payouts";
import { type VerifyDeps, verifyPayments } from "./verify-payments";

export interface PayoutSenderOptions {
	alert: AlertFn;
	backend: PayoutBackend;
	enabled: boolean;
	logger: Logger;
	now?: () => number;
	/** Called after an offer was made: its items are not free any more. */
	onOffer?: () => void;
	/** Called before each withdrawal is sent (the idle seat leaves the game server, #1332). */
	onWork?: () => void;
	retryBaseMs?: number;
	sleep?: (ms: number) => Promise<void>;
	steam: PayoutSteam;
	/** Reads the player's own gem payments on Steam once more before the offer. */
	verify?: Pick<VerifyDeps, "backend" | "steam">;
}

interface PayoutChecksDeps {
	alarm: VerifyDeps["alarm"];
	isStopped: () => boolean;
	options: PayoutSenderOptions;
	withRetry: <T>(fn: () => Promise<T>) => Promise<T>;
}

export class PayoutChecks {
	private readonly deps: PayoutChecksDeps;

	constructor(deps: PayoutChecksDeps) {
		this.deps = deps;
	}

	/**
	 * The last word before the offer. Steam first, because a payment it took back
	 * changes what the server says next. No answer from either counts as no.
	 */
	async mayOffer(orderId: string): Promise<boolean> {
		const { alarm, isStopped, options, withRetry } = this.deps;
		const { backend, logger: log, verify } = options;
		try {
			if (
				verify &&
				!(await verifyPayments({ ...verify, alarm, isStopped, log }, orderId))
			) {
				log.warn({ orderId }, "payments of the player not checked");
				return false;
			}
			return await withRetry(() => backend.payoutReady({ orderId }));
		} catch (error) {
			log.warn({ err: error, orderId }, "withdrawal not confirmed");
			return false;
		}
	}

	/**
	 * Whether an offer that waits for the player has to be taken back. Only a
	 * clear no does that: without an answer the offer stays, and the next look
	 * asks again.
	 */
	async refused(orderId: string, tradeOfferId: string): Promise<boolean> {
		const { backend, logger } = this.deps.options;
		try {
			return await backend.payoutRefused({ orderId, tradeOfferId });
		} catch (error) {
			logger.warn({ err: error, orderId }, "sent withdrawal not checked");
			return false;
		}
	}
}
