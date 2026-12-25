// Shared setup of the auction suites (auctions.test.ts, auction-close.test.ts,
// auction-bans.test.ts): a running auction and the escrow sum.
import { HOUR_MS } from "@hype/contracts/auction-rules";
import {
	BankItemModel,
	InventoryItemModel,
	LedgerEntryModel,
	MarketAuctionModel,
	NotificationModel,
} from "@hype/db";

import { type StartAuctionInput, startAuction } from "./auctions";
import type { Actor, ObjectId } from "./common";
import {
	creditsEverywhere,
	giveItem,
	makeItem,
	makeUser,
} from "./exchange-test-helpers";

/** A seller with a running auction: a $10.00 hat from $1.00, one day long. */
export async function runningAuction(input: Partial<StartAuctionInput> = {}) {
	const seller = await makeUser("seller");
	const item = await makeItem(1000);
	const row = await giveItem(seller, item._id);
	const auction = await startAuction(seller, {
		buyout: null,
		durationMs: 24 * HOUR_MS,
		inventoryItemId: row._id,
		startPrice: 100,
		...input,
	});
	return { auction, id: auction._id, item, seller };
}

export async function auctionOf(id: ObjectId) {
	const auction = await MarketAuctionModel.findById(id).lean();
	if (!auction) {
		throw new Error("no auction");
	}
	return auction;
}

/** Move the end of an auction to `endsAt`. */
export const endAt = (id: ObjectId, endsAt: Date) =>
	MarketAuctionModel.updateOne({ _id: id }, { $set: { endsAt } });

/** Credits of every player plus the leading bid of every running auction. */
export async function creditsWithBids(): Promise<number> {
	const running = await MarketAuctionModel.find({
		status: "active",
	}).lean();
	return (
		(await creditsEverywhere()) +
		running.reduce((sum, a) => sum + (a.leaderId ? (a.currentBid ?? 0) : 0), 0)
	);
}

/** Copies of an item in every inventory plus the ones auctions still hold. */
export async function copiesWithHeld(itemId: ObjectId): Promise<number> {
	const [owned, running] = await Promise.all([
		InventoryItemModel.countDocuments({ itemId }),
		MarketAuctionModel.find({ itemId, status: "active" }).lean(),
	]);
	const held = await BankItemModel.countDocuments({
		_id: { $in: running.flatMap((a) => a.heldItemId ?? []) },
	});
	return owned + held;
}

export const ledgerSum = async (actor: Actor, reason: string) => {
	const rows = await LedgerEntryModel.find({
		reason,
		userId: actor.userId,
	}).lean();
	return { count: rows.length, sum: rows.reduce((n, r) => n + r.delta, 0) };
};

export const noticesOf = (actor: Actor, type: string) =>
	NotificationModel.countDocuments({ recipientId: actor.userId, type });
