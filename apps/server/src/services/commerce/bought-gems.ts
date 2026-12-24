// Gems a player bought with TF2 items, from the trade bot or through staff who
// confirmed the metal order by hand (./metal-orders.ts). Steam can still take
// such a trade back for some days, so ./withdrawal-rules.ts waits (#524).
import { KeyPaymentModel, LedgerEntryModel } from "@hype/db";

import type { ClientSession, ObjectId } from "./types";

/** Ledger reason of a metal order that staff confirmed. */
export const STAFF_CONFIRMED = "exchange.buy";

/** One purchase: who, and when the gems came in. */
export interface BoughtGems {
	createdAt: Date;
	userId: ObjectId;
}

/** Every purchase after `since`. The reads run one after the other. */
export async function gemsBoughtSince(
	userIds: ObjectId[],
	since: Date,
	session?: ClientSession
): Promise<BoughtGems[]> {
	const opts = session ? { session } : {};
	const mine = { createdAt: { $gt: since }, userId: { $in: userIds } };
	const fromBot = await KeyPaymentModel.find(
		{ ...mine, product: "gems" },
		"createdAt userId",
		opts
	).lean<BoughtGems[]>();
	const fromStaff = await LedgerEntryModel.find(
		{
			...mine,
			currency: "gems",
			delta: { $gt: 0 },
			reason: STAFF_CONFIRMED,
		},
		"createdAt userId",
		opts
	).lean<BoughtGems[]>();
	return [...fromBot, ...fromStaff];
}
