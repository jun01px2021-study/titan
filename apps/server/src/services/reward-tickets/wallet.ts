// The reward ticket page and the Titan+ redemption. Staff grants go through the
// balance tool of every currency (services/admin/balance.ts), the history is
// the shared ledger.
//
// Redemption is the only way to spend tickets and it only buys Titan+ time,
// through the same `extendPlus` + `notifyPlusGift` path as advent and
// challenge rewards. It never touches gems, credits or metal.
import { DomainError } from "@hype/contracts/errors";
import type {
	RewardTicketRedeemInput,
	RewardTicketRedeemResult,
	RewardTicketSummary,
} from "@hype/contracts/reward-tickets";
import { LedgerEntryModel, mongoose, ProfileModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { extendPlus, isLifetime, notifyPlusGift } from "../commerce/plus";
import { debitTickets } from "./ledger";
import { pendingTickets } from "./pending";
import { getTicketSettings } from "./settings";

const DAY_MS = 86_400_000;

const oid = (id: string | mongoose.Types.ObjectId) =>
	typeof id === "string" ? new mongoose.Types.ObjectId(id) : id;

/** GET /api/commerce/tickets */
export async function ticketSummary(
	userId: string
): Promise<RewardTicketSummary> {
	const settings = await getTicketSettings();
	const [profile, redeemed, pending] = await Promise.all([
		ProfileModel.findOne(
			{ userId: oid(userId) },
			{ plusUntil: 1, tickets: 1 }
		).lean<{ plusUntil?: Date | null; tickets?: number }>(),
		LedgerEntryModel.aggregate<{ spent: number }>([
			{
				$match: {
					currency: "tickets",
					reason: "redeem.plus",
					userId: oid(userId),
				},
			},
			{ $group: { _id: null, spent: { $sum: { $subtract: [0, "$delta"] } } } },
		]),
		pendingTickets(userId, settings),
	]);
	const balance = profile?.tickets ?? 0;
	const spent = redeemed[0]?.spent ?? 0;
	return {
		balance,
		earned: balance + spent,
		pending,
		plusLifetime: isLifetime(profile?.plusUntil),
		plusUntil: profile?.plusUntil ? profile.plusUntil.toISOString() : null,
		settings,
		spent,
	};
}

/**
 * POST /api/commerce/tickets/redeem: spend `cost` tickets for `days` of
 * Titan+, atomically. The price must match the current settings (409
 * PRICE_CHANGED otherwise), the balance must cover it (409
 * INSUFFICIENT_TICKETS).
 */
export async function redeemTicketsForPlus(
	userId: string,
	input: RewardTicketRedeemInput
): Promise<RewardTicketRedeemResult> {
	return await withTransaction(async (session) => {
		const settings = await getTicketSettings(session);
		if (
			settings.redeemCost !== input.cost ||
			settings.redeemDays !== input.days
		) {
			throw new DomainError(
				409,
				"PRICE_CHANGED",
				"The Titan+ price changed. Check the new price and try again.",
				{ cost: settings.redeemCost, days: settings.redeemDays }
			);
		}
		const profile = await ProfileModel.findOne(
			{ userId: oid(userId) },
			{ plusUntil: 1 },
			{ session }
		).lean<{ plusUntil?: Date | null }>();
		if (isLifetime(profile?.plusUntil)) {
			throw new DomainError(
				409,
				"PLUS_LIFETIME",
				"You already have lifetime Titan+, so there is nothing to redeem."
			);
		}
		const balance = await debitTickets(
			oid(userId),
			settings.redeemCost,
			{
				meta: { days: settings.redeemDays },
				reason: "redeem.plus",
				refType: "plus",
			},
			session
		);
		const until = await extendPlus(
			userId,
			settings.redeemDays * DAY_MS,
			session
		);
		const span =
			settings.redeemDays === 1 ? "1 day" : `${settings.redeemDays} days`;
		await notifyPlusGift(
			userId,
			until,
			`You redeemed ${settings.redeemCost} tickets for ${span} of Titan+.`,
			session
		);
		return {
			balance,
			cost: settings.redeemCost,
			days: settings.redeemDays,
			plusUntil: until.toISOString(),
		};
	});
}
