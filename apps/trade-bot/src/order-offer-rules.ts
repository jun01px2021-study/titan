// The rules for the offers the bot sends for orders (order-offers.ts): what
// such an offer must look like, which items it asks for, and what becomes of
// it. No calls that change anything are made here.
import type { OrderOfferJob, OrderOfferOrder } from "./order-offer-backend";
import {
	type OrderOfferSteam,
	PrivateBackpackError,
	type SentOrderOffer,
} from "./steam-order-offers";
import { FAILED_STATES, failedReasonOf } from "./trade-wait";
import {
	type BotItem,
	botItemOf,
	type OfferItem,
	OfferState,
} from "./validator";

/** Steam's words for a trade link that does not work. */
const BAD_LINK = /trade url|no longer valid|not available to trade/i;

/** Steam answered, and asking again changes nothing. */
export const isFinalAnswer = (error: unknown): boolean =>
	error instanceof PrivateBackpackError ||
	BAD_LINK.test((error as Error).message);

/** Exactly `count` tradable items of the kind, or null when the player has fewer. */
export function pickItems(
	items: OfferItem[],
	give: BotItem,
	count: number
): string[] | null {
	const fitting = new Set(
		items
			.filter((i) => i.tradable === true && botItemOf(i) === give)
			.map((i) => i.assetid)
	);
	return fitting.size < count ? null : [...fitting].slice(0, count);
}

/** Gives nothing, and is for this player with this order's text. */
export const isOurs = (
	offer: SentOrderOffer,
	order: OrderOfferOrder
): boolean =>
	offer.itemsToGive.length === 0 &&
	offer.partner === order.steamId &&
	offer.message === order.message;

/** And asks for the order's items, no more and no less (names can still be missing). */
export const asksForOrder = (
	offer: SentOrderOffer,
	order: OrderOfferOrder
): boolean =>
	isOurs(offer, order) &&
	offer.itemsToReceive.length === order.count &&
	offer.itemsToReceive.every(
		(i) => i.market_hash_name === undefined || botItemOf(i) === order.give
	);

export const isAccepted = (state: number): boolean =>
	state === OfferState.Accepted || state === OfferState.InEscrow;

/** What to do with an offer Steam shows for an order. `alarm`: staff are told. */
export type Verdict =
	| { action: "accepted" | "keep" }
	| { action: "release"; reason: string }
	| { action: "takeBack"; alarm?: string; reason: string };

export function judge(
	offer: SentOrderOffer,
	order: OrderOfferOrder,
	cancel: boolean
): Verdict {
	if (isAccepted(offer.state)) {
		return { action: "accepted" };
	}
	if (FAILED_STATES.has(offer.state)) {
		return { action: "release", reason: failedReasonOf(offer.state) };
	}
	if (!asksForOrder(offer, order)) {
		return {
			action: "takeBack",
			alarm: "order_offer.mismatch",
			reason: "SEND_FAILED",
		};
	}
	if (offer.state === OfferState.CreatedNeedsConfirmation) {
		// An offer that gives nothing never needs one: something is wrong.
		return {
			action: "takeBack",
			alarm: "order_offer.needs_confirmation",
			reason: "CONFIRMATION_REQUIRED",
		};
	}
	return cancel
		? { action: "takeBack", reason: "NOT_NEEDED" }
		: { action: "keep" };
}

/** The items to ask for, or why the player gets no offer. */
export async function prepareOffer(
	job: OrderOfferJob,
	steam: OrderOfferSteam,
	read: <T>(fn: () => Promise<T>) => Promise<T>
): Promise<string[] | string> {
	const player = { steamId: job.steamId, token: job.token };
	try {
		const hold = await read(() => steam.holdDays(player));
		if (hold.them > 0) {
			return "TRADE_HOLD";
		}
		if (hold.me > 0) {
			return "BOT_ESCROW";
		}
		const items = await read(() => steam.playerItems(player));
		return pickItems(items, job.give, job.count) ?? "ITEMS_MISSING";
	} catch (error) {
		if (error instanceof PrivateBackpackError) {
			return "PRIVATE_BACKPACK";
		}
		if (isFinalAnswer(error)) {
			return "SEND_FAILED";
		}
		throw error;
	}
}
