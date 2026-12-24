// A player takes back a gem withdrawal (#209) while it still waits in the
// staff queue: no staff member closed it and it was never approved for the
// trade bot. The move to "cancelled" is one conditional update, and the gem
// refund and stock release share its transaction. So a double click, a
// second tab, staff delivering, failing or refunding it, staff approving it
// for the bot, or the bot claiming it all race on that one update: whoever
// moves the order first wins, and the gems come back at most once.
import type { WithdrawalCancelResult } from "@hype/contracts/exchange-hub";
import { ExchangeOrderModel, ProfileModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import { credit } from "@hype/db/lib/wallet";

import { collectDebt } from "../tradebot/collect-debt";
import { CommerceError } from "./errors";
import { CANCELLABLE_WITHDRAWAL, type ExchangeOrderLean } from "./exchange";
import { refundGemsOf, releaseStock } from "./order-settle";
import type { ObjectId } from "./types";

type Id = string | ObjectId;

export function cancelWithdrawal(
	userId: Id,
	orderId: string,
	now = new Date()
): Promise<WithdrawalCancelResult> {
	return withTransaction(async (session) => {
		const order = await ExchangeOrderModel.findOneAndUpdate(
			{ _id: orderId, userId, ...CANCELLABLE_WITHDRAWAL },
			{ $set: { handledAt: now, status: "cancelled" } },
			{ returnDocument: "after", session }
		).lean<ExchangeOrderLean>();
		if (!order) {
			return await notCancelled(userId, orderId, session);
		}
		await releaseStock([order], session);
		const back = refundGemsOf(order);
		let paid = 0;
		if (back > 0) {
			await credit(userId, "gems", back, {
				reason: "exchange.cancel",
				ref: { id: order._id, type: "ExchangeOrder" },
				session,
			});
			paid = await collectDebt(userId, back, session);
		}
		return {
			gems: await gemsOf(userId, session),
			id: String(order._id),
			refundedGems: back - paid,
			replayed: false,
		};
	});
}

type Session = Parameters<typeof releaseStock>[1];

const gemsOf = async (userId: Id, session: Session): Promise<number> =>
	(
		await ProfileModel.findOne({ userId }, "gems", { session }).lean<{
			gems?: number;
		}>()
	)?.gems ?? 0;

/** Already cancelled → the same answer again; otherwise why it can't be. */
async function notCancelled(
	userId: Id,
	orderId: string,
	session: Session
): Promise<WithdrawalCancelResult> {
	const order = await ExchangeOrderModel.findOne(
		{ _id: orderId, userId },
		"status type",
		{ session }
	).lean<Pick<ExchangeOrderLean, "status" | "type">>();
	if (!order || order.type !== CANCELLABLE_WITHDRAWAL.type) {
		throw new CommerceError(404, "ORDER_NOT_FOUND", "Order not found");
	}
	if (order.status === "cancelled") {
		return {
			gems: await gemsOf(userId, session),
			id: orderId,
			refundedGems: 0,
			replayed: true,
		};
	}
	throw new CommerceError(
		409,
		"ORDER_NOT_CANCELLABLE",
		order.status === "pending"
			? "Staff are already handling this order, so it can't be cancelled."
			: "This order is closed, so it can't be cancelled."
	);
}
