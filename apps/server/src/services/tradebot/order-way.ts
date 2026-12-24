// The two ways to pay an order: the bot sends a trade offer the player accepts,
// or the player sends the items with the order code. The player picks one with
// the order and may switch while it is open. Only one offer ever pays an order
// (order-offers.ts, bot-orders.ts), so an offer that is accepted in the second
// of a switch still counts, once.
import { KeyPaymentOrderModel } from "@hype/db";

import { botStatus } from "./bot-status";
import type { TradebotConfig } from "./config";
import { TradebotError } from "./errors";
import { declineMessage } from "./messages";
import { tokenFor } from "./order-offers";
import {
	type Id,
	type OrderLean,
	type SerializedKeyOrder,
	serializeOrder,
} from "./records";

const notPending = () =>
	new TradebotError(
		409,
		"ORDER_NOT_PENDING",
		"This order no longer waits for a trade offer"
	);

/** The player's own order while it still waits for an offer. */
async function waitingOrder(
	userId: Id,
	orderId: string,
	now: Date
): Promise<OrderLean> {
	const order = await KeyPaymentOrderModel.findOne({
		_id: orderId,
		userId,
	}).lean<OrderLean>();
	if (!order) {
		throw new TradebotError(404, "ORDER_NOT_FOUND", "Order not found");
	}
	if (order.status !== "pending" || order.expiresAt <= now) {
		throw notPending();
	}
	return order;
}

/**
 * The bot sends the offer: the first one, a new one after the last is gone, or
 * instead of the code.
 */
export async function requestBotOffer(
	userId: Id,
	orderId: string,
	config: TradebotConfig,
	now = new Date()
): Promise<SerializedKeyOrder> {
	const order = await waitingOrder(userId, orderId, now);
	if (!(await botStatus(config, now, orderId)).sendsOffers) {
		throw new TradebotError(
			503,
			"BOT_OFFERS_OFF",
			"The bot cannot send a trade offer right now. Send the items yourself with the code."
		);
	}
	if (!(await tokenFor(order))) {
		throw new TradebotError(
			409,
			"NO_TRADE_LINK",
			declineMessage("NO_TRADE_LINK")
		);
	}
	const waiting = { _id: order._id, status: "pending" } as const;
	// Wanted, sending or sent already: the same offer, never a second one.
	await KeyPaymentOrderModel.updateOne(
		{
			...waiting,
			"botOffer.state": { $nin: ["wanted", "sending", "sent", "extra"] },
		},
		{
			$set: { "botOffer.state": "wanted" },
			$unset: {
				"botOffer.claimedAt": "",
				"botOffer.reason": "",
				"botOffer.sentAt": "",
				"botOffer.tradeOfferId": "",
			},
		}
	);
	const fresh = await KeyPaymentOrderModel.findOneAndUpdate(
		waiting,
		{ $set: { way: "bot" } },
		{ returnDocument: "after" }
	).lean<OrderLean>();
	if (!fresh) {
		throw notPending();
	}
	return serializeOrder(fresh, config, now.getTime());
}

/** The player sends the items with the code: the bot makes no offer and takes an open one back. */
export async function sendItMyself(
	userId: Id,
	orderId: string,
	config: TradebotConfig,
	now = new Date()
): Promise<SerializedKeyOrder> {
	const order = await waitingOrder(userId, orderId, now);
	const switched = await KeyPaymentOrderModel.findOneAndUpdate(
		{ _id: order._id, status: "pending" },
		{ $set: { way: "self" } },
		{ returnDocument: "after" }
	).lean<OrderLean>();
	if (!switched) {
		throw notPending();
	}
	return serializeOrder(switched, config, now.getTime());
}
