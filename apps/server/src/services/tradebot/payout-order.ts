// A gem withdrawal the bot delivers: the stored order, and what it allows the
// bot to send. Shared by the bot's side (./payouts) and the staff's side
// (./payouts-admin).
import type {
	BotPayoutOrder,
	BotPayoutState,
} from "@hype/contracts/bot-exchange";
import { tradeOfferPartner } from "@hype/contracts/tf2-trading/steam";
import { ExchangeOrderModel, ProfileModel } from "@hype/db";
import { tryToSteamId64 } from "@hype/db/lib/steamid";

import { SCRAP_PER_REFINED } from "../commerce/constants";
import { type ExchangeOrderLean, orderDate } from "../commerce/exchange";
import type { ClientSession, ObjectId } from "../commerce/types";
import { isFlagEnabledFresh } from "../core/flags";
import { payoutsOpen, type TradebotConfig } from "./config";
import { TradebotError } from "./errors";

/** A claim without an offer id after this long needs a person. */
export const PAYOUT_SENDING_MAX_MS = 10 * 60_000;

interface PayoutLean {
	activeAt?: Date;
	approvedAt: Date;
	approvedById: ObjectId;
	assetIds?: string[];
	claimedAt?: Date;
	offerIds?: string[];
	reason?: string;
	sentAt?: Date;
	state: BotPayoutState;
	steamWaitSince?: Date;
	tradeId?: string;
	tradeOfferId?: string;
	tradeStatus?: number;
}

export type PayoutOrderLean = Omit<ExchangeOrderLean, "payout"> & {
	payout?: PayoutLean | null;
	steamId?: string;
};

/** A withdrawal nobody has finished yet. */
export const WITHDRAWAL = { status: "pending", type: "Withdraw Gems" } as const;

export const conflict = (code: string, message: string) =>
	new TradebotError(409, code, message);

export const payoutMessage = (orderId: string): string =>
	`titan.tf withdrawal ${orderId}`;

/**
 * The bot may take and send withdrawals: the server is set up for it, the
 * start date has passed, and staff left the `botWithdrawals` switch on
 * (/admin/flags; read past the cache, so off works at once). Offers that were
 * already sent are followed to their end whatever this says.
 */
export const sendingAllowed = async (
	config: TradebotConfig,
	now: Date
): Promise<boolean> =>
	payoutsOpen(config, now) && (await isFlagEnabledFresh("botWithdrawals"));

export async function assertOpen(
	config: TradebotConfig,
	now: Date
): Promise<void> {
	if (!(await sendingAllowed(config, now))) {
		throw new TradebotError(
			503,
			"PAYOUTS_OFF",
			"The bot does not send withdrawals yet. Deliver them by hand."
		);
	}
}

/**
 * What the order allows the bot to send, checked again at approval and at the
 * claim: whole refined, under the limit, to the account that asked for it.
 */
export async function payoutTarget(
	order: PayoutOrderLean,
	config: TradebotConfig,
	session: ClientSession
): Promise<BotPayoutOrder> {
	const refined = order.amount / SCRAP_PER_REFINED;
	if (!Number.isSafeInteger(refined) || refined < 1) {
		throw conflict("PAYOUT_AMOUNT", "This is not a whole number of refined");
	}
	if (refined > config.payouts.maxRefined) {
		throw conflict(
			"PAYOUT_TOO_LARGE",
			`The bot sends at most ${config.payouts.maxRefined} refined at once. Deliver this one by hand.`
		);
	}
	const profile = await ProfileModel.findOne(
		{ userId: order.userId },
		"steamId tradeUrl",
		{ session }
	).lean<{ steamId?: string; tradeUrl?: string }>();
	const tradeUrl = profile?.tradeUrl?.trim() ?? "";
	const partner = tradeOfferPartner(tradeUrl);
	const steamId = partner ? tryToSteamId64(partner) : null;
	const token = new URLSearchParams(tradeUrl.split("?")[1]).get("token");
	if (
		!(steamId && token) ||
		steamId !== order.steamId ||
		steamId !== profile?.steamId
	) {
		throw conflict(
			"PAYOUT_TRADE_URL",
			"The player's trade link is missing or belongs to another Steam account"
		);
	}
	const orderId = String(order._id);
	return {
		message: payoutMessage(orderId),
		orderId,
		refined,
		since: orderDate(order).toISOString(),
		steamId,
		token,
	};
}

export const findOrder = async (
	orderId: string,
	session?: ClientSession
): Promise<PayoutOrderLean> => {
	const order = await ExchangeOrderModel.findOne(
		{ _id: orderId, type: WITHDRAWAL.type },
		null,
		{ session }
	).lean<PayoutOrderLean>();
	if (!order) {
		throw new TradebotError(404, "PAYOUT_NOT_FOUND", "Withdrawal not found");
	}
	return order;
};
