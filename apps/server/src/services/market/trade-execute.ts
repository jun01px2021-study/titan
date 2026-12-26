// The swap of an accepted trade offer (accept_offer.php): every item changes
// owner through the item gateway (one `traded` history entry per item, in
// this transaction), then credits and gems move, and whoever received them
// pays the trade tax of the offer (#147). Split out of ./trades.ts.
import { tradesCreditsForGems } from "@hype/contracts/market-limits";
import { tradeTaxOf } from "@hype/contracts/trade-tax-limits";
import { TradeItemModel } from "@hype/db";
import { applyDeltas, InsufficientFunds } from "@hype/db/lib/wallet";

import { handOver, pruneLoadout } from "../inventory";
import { originOfTradeGift, TRADE_GIFT_VIA } from "../inventory/item-origin";

import type { ObjectId, Session } from "./common";
import { offerAmounts, offerTaxPercent } from "./trade-tax";
import type { OfferLean } from "./trade-views";

/**
 * An item is gone, the sender cannot pay, or the offer swaps credits for gems
 * (sent before that was refused): the offer is voided by the caller.
 */
export class TradeInvalid extends Error {}

/** The player who accepts is short: they can pay later, so the offer stays (#2217). */
export class PartnerShort extends InsufficientFunds {}

/** One wallet move of the swap; says so when it is the partner who is short. */
async function pay(
	userId: ObjectId,
	deltas: Record<string, number>,
	partnerId: ObjectId,
	options: Parameters<typeof applyDeltas>[2]
) {
	try {
		await applyDeltas(userId, deltas, options);
	} catch (error) {
		throw userId === partnerId && error instanceof InsufficientFunds
			? new PartnerShort(error.currency, error.required)
			: error;
	}
}

export async function executeOffer(offer: OfferLean, session: Session) {
	if (
		tradesCreditsForGems({
			myCredits: offer.money,
			myGems: offer.gems,
			theirCredits: offer.partnerMoney,
			theirGems: offer.partnerGems,
		})
	) {
		throw new TradeInvalid();
	}
	const tradeItems = await TradeItemModel.find({ tradeId: offer._id }, null, {
		session,
	}).lean();
	const ref = { id: offer._id, type: "TradeOffer" };
	// Only the partner accepts.
	const actorId = offer.partnerId;
	// A gift offer marks what the partner receives "Gifted by" the sender (#1351).
	const gift = offer.gift
		? originOfTradeGift(offer.senderId, new Date())
		: null;
	for (const ti of tradeItems) {
		const toSender = String(ti.ownerId) === String(offer.partnerId);
		const newOwner = toSender ? offer.senderId : offer.partnerId;
		const newSteamId = toSender ? offer.senderSteamId : offer.partnerSteamId;
		const given = gift && !toSender ? gift : null;
		// Conditional on the old owner: only one of two racing accepts moves it.
		// biome-ignore lint/performance/noAwaitInLoops: sequential conditional updates inside one transaction
		const serial = await handOver(
			ti.inventoryItemId,
			ti.ownerId,
			{ steamId: newSteamId, userId: newOwner },
			given
				? { actorId, event: "traded", origin: given, ref, via: TRADE_GIFT_VIA }
				: { actorId, event: "traded", ref },
			session
		);
		if (serial === null) {
			throw new TradeInvalid();
		}
		if (ti.serial !== serial) {
			// The offer keeps the serial so its items link to their history.
			await TradeItemModel.updateOne(
				{ _id: ti._id },
				{ $set: { serial } },
				{ session }
			);
		}
	}
	// Traded items leave their owner: unequip the last copies on both sides.
	await pruneLoadout(offer.senderId, { session });
	await pruneLoadout(offer.partnerId, { session });
	// What each side pays for what the other one gave: a row of its own.
	const percent = offerTaxPercent(offer);
	const amounts = offerAmounts(offer);
	const senderTax = tradeTaxOf(amounts.partner, percent);
	const partnerTax = tradeTaxOf(amounts.sender, percent);
	// Debit both sides first (guarded: never negative), then credit, then tax.
	const moves: [ObjectId, Record<string, number>, string][] = [
		[
			offer.senderId,
			{ credits: -offer.money, gems: -offer.gems },
			"trade.give",
		],
		[
			offer.partnerId,
			{ credits: -offer.partnerMoney, gems: -offer.partnerGems },
			"trade.give",
		],
		[
			offer.senderId,
			{ credits: offer.partnerMoney, gems: offer.partnerGems },
			"trade.receive",
		],
		[
			offer.partnerId,
			{ credits: offer.money, gems: offer.gems },
			"trade.receive",
		],
		[
			offer.senderId,
			{ credits: -senderTax.credits, gems: -senderTax.gems },
			"trade.tax",
		],
		[
			offer.partnerId,
			{ credits: -partnerTax.credits, gems: -partnerTax.gems },
			"trade.tax",
		],
	];
	for (const [userId, deltas, reason] of moves) {
		if (Object.values(deltas).some((v) => v !== 0)) {
			// biome-ignore lint/performance/noAwaitInLoops: ordered wallet ops inside one transaction
			await pay(userId, deltas, offer.partnerId, { reason, ref, session });
		}
	}
}
