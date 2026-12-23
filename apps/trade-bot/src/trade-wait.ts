// What became of an accepted trade offer. An accepted offer alone is not a
// trade: the items only count once the exchange behind it (GetTradeStatus) is
// Complete, and until then it can still fail or roll back.
import type { Logger } from "pino";

import { backoffDelay } from "./backoff";
import {
	type OfferItem,
	type OfferSnapshot,
	OfferState,
	TRADE_IN_PROGRESS,
	TRADE_ROLLED_BACK,
	TradeStatus,
} from "./validator";

/** The Steam exchange behind an accepted offer (GetTradeStatus). */
export interface TradeExchange {
	/** Received items with their NEW (post-trade) asset ids and descriptions. */
	received: OfferItem[];
	/** ETradeStatus. */
	status: number;
	tradeId: string;
}

/** Steam operations the processors need (implemented by SteamBot, faked in tests). */
export interface SteamPort {
	/** Accept a received offer. "pending" = Steam wants a mobile confirmation (never given). */
	accept: (offerId: string) => Promise<"accepted" | "pending" | "escrow">;
	decline: (offerId: string) => Promise<void>;
	getEscrowDays: (offerId: string) => Promise<{ me: number; them: number }>;
	/** Trade status + received items of an accepted offer; throws while Steam has no data yet. */
	getExchange: (offerId: string) => Promise<TradeExchange>;
	/** Fresh state from Steam. */
	getOffer: (offerId: string) => Promise<OfferSnapshot>;
	/**
	 * Whether every asset id is in the bot's TF2 backpack now. Credit waits
	 * until it is (#1253); a port without it skips the check.
	 */
	hasAssets?: (assetIds: string[]) => Promise<boolean>;
}

/** Offer states in which the items never moved and never will. */
export const FAILED_STATES = new Set<number>([
	OfferState.Invalid,
	OfferState.Countered,
	OfferState.Expired,
	OfferState.Canceled,
	OfferState.Declined,
	OfferState.InvalidItems,
	OfferState.CanceledBySecondFactor,
]);

/**
 * The reason code the backend shows the player when an offer ends in a failed
 * state (apps/server/src/services/tradebot/trade-states.ts OFFER_STATE_RULES).
 */
const FAILED_REASONS: Record<number, string> = {
	[OfferState.Invalid]: "STEAM_INVALID",
	[OfferState.Countered]: "STEAM_COUNTERED",
	[OfferState.Expired]: "STEAM_EXPIRED",
	[OfferState.Canceled]: "STEAM_CANCELED",
	[OfferState.Declined]: "STEAM_DECLINED",
	[OfferState.InvalidItems]: "STEAM_INVALID_ITEMS",
	[OfferState.CanceledBySecondFactor]: "STEAM_CANCELED_GUARD",
};
export const failedReasonOf = (state: number): string =>
	FAILED_REASONS[state] ?? "STEAM_FAILED";

const nameOf =
	(table: Record<string, number>) =>
	(value: number): string =>
		Object.entries(table).find(([, v]) => v === value)?.[0] ?? String(value);
export const stateName = nameOf(OfferState);
export const tradeStatusName = nameOf(TradeStatus);

export type TradeResult =
	| { exchange: TradeExchange; result: "complete" }
	/** The items did not change hands (or Steam took them back). `reason`: the player's message code. */
	| { reason: string; result: "failed"; why: string }
	/** Not settled yet (trade hold, or Steam is still busy): look again later. */
	| { escrow: boolean; result: "pending" };

export interface TradeWaitDeps {
	isStopped: () => boolean;
	log: Logger;
	now: () => number;
	retryBaseMs: number;
	sleep: (ms: number) => Promise<void>;
	steam: Pick<SteamPort, "getExchange" | "getOffer">;
}

const PENDING = { escrow: false, result: "pending" } as const;
const IN_ESCROW = { escrow: true, result: "pending" } as const;

/** null = Steam is still committing the trade (keep waiting). */
async function exchangeResult(
	{ log, steam }: TradeWaitDeps,
	tradeOfferId: string
): Promise<TradeResult | null> {
	const exchange = await steam
		.getExchange(tradeOfferId)
		.catch((error: unknown) => {
			// "no trade ID" / "Data temporarily unavailable": not committed yet
			log.debug({ err: error, tradeOfferId }, "exchange not available yet");
			return null;
		});
	if (!exchange || TRADE_IN_PROGRESS.has(exchange.status)) {
		return null;
	}
	if (exchange.status === TradeStatus.Complete) {
		return { exchange, result: "complete" };
	}
	if (exchange.status === TradeStatus.InEscrow) {
		return IN_ESCROW;
	}
	return TRADE_ROLLED_BACK.has(exchange.status)
		? {
				reason: "STEAM_ROLLED_BACK",
				result: "failed",
				why: `trade ${tradeStatusName(exchange.status)}`,
			}
		: null;
}

/** Wait (at most `waitMs`) for Accepted AND Complete; waitMs 0 looks once. */
export async function waitForTrade(
	deps: TradeWaitDeps,
	tradeOfferId: string,
	waitMs: number
): Promise<TradeResult> {
	const { log } = deps;
	const deadline = deps.now() + waitMs;
	let state: number = OfferState.Active;
	for (let attempt = 0; ; attempt += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: polling Steam for the final state
		const fresh = await deps.steam
			.getOffer(tradeOfferId)
			.catch((error: unknown) => {
				log.warn({ err: error, tradeOfferId }, "getOffer failed");
				return null;
			});
		state = fresh?.state ?? state;
		if (state === OfferState.Accepted) {
			const settled = await exchangeResult(deps, tradeOfferId);
			if (settled) {
				return settled;
			}
		} else if (state === OfferState.InEscrow) {
			return IN_ESCROW;
		} else if (FAILED_STATES.has(state)) {
			return {
				reason: failedReasonOf(state),
				result: "failed",
				why: stateName(state),
			};
		}
		if (deps.now() >= deadline || deps.isStopped()) {
			log.warn(
				{ state: stateName(state), tradeOfferId },
				"trade not settled yet; reconciliation will pick it up"
			);
			return PENDING;
		}
		await deps.sleep(
			backoffDelay(attempt, { baseMs: deps.retryBaseMs, maxMs: 30_000 })
		);
	}
}

/** Steam offer state → reason the backend keeps for a withdrawal that came back. */
export const RETURN_REASON: Record<number, string> = {
	[OfferState.Canceled]: "CANCELED",
	[OfferState.CanceledBySecondFactor]: "NOT_CONFIRMED",
	[OfferState.Countered]: "COUNTERED",
	[OfferState.Declined]: "DECLINED",
	[OfferState.Expired]: "EXPIRED",
	[OfferState.InvalidItems]: "ITEMS_GONE",
};
