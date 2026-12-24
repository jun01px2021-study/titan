// Titan+ bought with money: the membership, the ledger rows and the receipt.
import { ActivityModel, DonationModel, PLUS_MONTH_MS } from "@hype/db";

import { extendPlus, hasHadPlus, notifyPlusRenewed } from "./plus";
import type { ClientSession, ObjectId } from "./types";
import type { CommerceProfile } from "./users";

export interface PlusPurchaseGrant {
	/** Amount paid in cents of `currency` (donation ledger / monthly goal). */
	amountCents: number;
	currency: string;
	/** Duration bought, before the first-time bonus month. */
	durationMs: number;
	/** Purchase is eligible for the one-time first-subscription bonus month. */
	firstTimeEligible: boolean;
	/** Staff member who recorded the payment (manual fulfilment). */
	grantedById?: ObjectId | string | undefined;
	/** PaymentOrder this grant belongs to (Donation link + activity ref). */
	paymentOrderId: ObjectId;
}

/**
 * Titan+ grant for a paid purchase (Polar order, TF2 key payment, ...):
 * extends Titan+ (+1 bonus month for first-time subscribers), records the
 * Donation, sends the welcome notification and the feed activity. Callers
 * provide idempotency (a unique PaymentOrder) and the transaction `session`.
 */
export async function grantPlusPurchase(
	profile: CommerceProfile,
	grant: PlusPurchaseGrant,
	session: ClientSession
): Promise<{ bonusMonth: boolean; grantedMs: number; plusUntil: string }> {
	const firstTime =
		grant.firstTimeEligible && !(await hasHadPlus(profile, session));
	const grantedMs = grant.durationMs + (firstTime ? PLUS_MONTH_MS : 0);
	const until = await extendPlus(profile.userId, grantedMs, session);
	await DonationModel.create(
		[
			{
				amountCents: grant.amountCents,
				currency: grant.currency,
				...(grant.grantedById ? { grantedById: grant.grantedById } : {}),
				months: Math.round(grantedMs / PLUS_MONTH_MS),
				paymentOrderId: grant.paymentOrderId,
				steamId: profile.steamId,
				type: "plus",
				userId: profile.userId,
			},
		],
		{ session }
	);
	await notifyPlusRenewed(profile.userId, until, session);
	await ActivityModel.create(
		[
			{
				actorId: profile.userId,
				payload: {
					amountCents: grant.amountCents,
					currency: grant.currency,
					months: Math.round(grantedMs / PLUS_MONTH_MS),
				},
				refId: String(grant.paymentOrderId),
				refType: "PaymentOrder",
				type: "plus.purchase",
			},
		],
		{ session }
	);
	return { bonusMonth: firstTime, grantedMs, plusUntil: until.toISOString() };
}
