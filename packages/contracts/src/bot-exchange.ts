// The trade bot in the Gems exchange (/bank): what a player can give and get,
// the order they pay with a Steam trade offer, and the items they donated.
// Shared by the API server and the web app. Credits are integer cents.
import { z } from "zod";

import { BOT_ITEMS } from "./bot-exchange-limits";
import { METAL_ORDER_MAX_REFINED } from "./exchange-hub";
import { withdrawalRequirementSchema } from "./withdrawal-requirements";

export {
	BOT_ITEM_NAMES,
	BOT_ITEMS,
	BOT_PRODUCTS,
	type BotItem,
	type BotProduct,
} from "./bot-exchange-limits";

/** Most keys one order may ask for. */
export const BOT_ORDER_MAX_KEYS = 100;

/** Titan+ is asked for in months (paid with keys), gems and credits in items. */
export const botOrderRequestSchema = z.union([
	z.object({
		amount: z.number().int().positive().max(METAL_ORDER_MAX_REFINED),
		give: z.enum(BOT_ITEMS),
		want: z.enum(["gems", "credits"]),
	}),
	z.object({ months: z.number().int().positive().max(120) }),
]);
export type BotOrderRequest = z.infer<typeof botOrderRequestSchema>;

/** What the bot pays right now (part of GET /api/tradebot/config). */
export interface BotRates {
	/** Credits for metal come in these packages only. */
	creditPackages: { creditsCents: number; refined: number }[];
	/** 0 = keys cannot be traded for gems (no price is set). */
	gemsPerKey: number;
	gemsPerRefined: number;
	maxKeys: number;
	maxRefined: number;
}

/** An item the bot sees in an offer. */
export const botOfferItemSchema = z.object({
	assetId: z.string().regex(/^\d{1,20}$/, "Invalid asset id"),
	/** What the bot recognised it as; `other` has no price here. */
	kind: z.enum([...BOT_ITEMS, "other"]),
	name: z.string().trim().min(1).max(200),
});
export type BotOfferItem = z.infer<typeof botOfferItemSchema>;

export const botDonationSchema = z.object({
	at: z.iso.datetime(),
	id: z.string(),
	items: z.array(z.object({ count: z.number().int(), name: z.string() })),
	/** Steam took the items back from the bot after the trade. */
	reversed: z.boolean(),
	/** Items without a price on the site: counted, never valued. */
	unpricedItems: z.number().int(),
	/** Keys and refined at the site's price, USD cents. */
	valueCents: z.number().int(),
});
export type BotDonation = z.infer<typeof botDonationSchema>;

export const botDonationsSchema = z.object({
	items: z.array(botDonationSchema),
	total: z.number().int(),
	valueCents: z.number().int(),
});
export type BotDonations = z.infer<typeof botDonationsSchema>;

/** The server's answer about an offer that names no order. */
export const botDonationDecisionSchema = z.object({
	/** `done` = this offer was already recorded. */
	action: z.enum(["accept", "decline", "done"]),
	/** Why it must be declined. */
	reason: z.string().optional(),
});
export type BotDonationDecision = z.infer<typeof botDonationDecisionSchema>;

/* ------------------------- withdrawals by the bot ------------------------- */

/** Where a withdrawal is that staff handed to the bot. */
export const BOT_PAYOUT_STATES = [
	"approved",
	"sending",
	"sent",
	"done",
	"returned",
	"review",
] as const;
export type BotPayoutState = (typeof BOT_PAYOUT_STATES)[number];

/** The bot stopped before it made an offer: staff may hand the withdrawal over again. */
export const BOT_PAYOUT_RETRY_REASONS = [
	"BOT_ESCROW",
	"NO_METAL",
	"NOT_PREPARED",
	"REQUIREMENTS",
] as const;

/** What the bot must send: this much Refined Metal, to this account, nothing else. */
export const botPayoutOrderSchema = z.object({
	/** Text of the Steam offer; also how the bot finds it again after a crash. */
	message: z.string(),
	orderId: z.string(),
	refined: z.number().int().positive(),
	/** When the player ordered it: no offer for it can be older. */
	since: z.iso.datetime(),
	steamId: z.string(),
	/** The access token of the player's trade link. */
	token: z.string(),
});
export type BotPayoutOrder = z.infer<typeof botPayoutOrderSchema>;

/** A withdrawal the bot still has to finish. */
export const botPayoutOpenSchema = botPayoutOrderSchema.extend({
	active: z.boolean(),
	claimedAt: z.iso.datetime().nullable(),
	state: z.enum(["sending", "sent"]),
	tradeOfferId: z.string().nullable(),
});
export type BotPayoutOpen = z.infer<typeof botPayoutOpenSchema>;

/** An offer that must not stay open: it is not the one its withdrawal is paid with. */
export const botPayoutLeftoverSchema = botPayoutOrderSchema
	.pick({ message: true, orderId: true, refined: true, steamId: true })
	.extend({ tradeOfferId: z.string() });
export type BotPayoutLeftover = z.infer<typeof botPayoutLeftoverSchema>;

/** A withdrawal in the staff list, with what the bot did for it. */
export const botPayoutRowSchema = z.object({
	approvedAt: z.iso.datetime().nullable(),
	/** The player has an active ban. */
	banned: z.boolean(),
	/** The bot may still take it (while it sends), handed over by this viewer. */
	canApprove: z.boolean(),
	date: z.iso.datetime(),
	id: z.string(),
	/** Withdrawal requirements not met or not checked now (open orders only). */
	missing: z.array(withdrawalRequirementSchema),
	name: z.string(),
	/** Every Steam offer known for it. */
	offerIds: z.array(z.string()),
	/** What the player still owes from payments that were taken back. */
	owed: z.object({
		/** Cents. */
		credits: z.number().int(),
		gems: z.number().int(),
	}),
	reason: z.string().nullable(),
	refined: z.number().int(),
	/** null = not handed to the bot (staff deliver it by hand). */
	state: z.enum(BOT_PAYOUT_STATES).nullable(),
	/** Staff must look at the bot's offers on Steam before they close it. */
	steamCheck: z.boolean(),
	/** When Steam last answered about bans of the account (open orders only). */
	steamCheckedAt: z.iso.datetime().nullable(),
	steamId: z.string(),
	/** The bot wants to take it, and Steam has not answered since then. */
	steamWaitSince: z.iso.datetime().nullable(),
	tradeOfferId: z.string().nullable(),
});
export type BotPayoutRow = z.infer<typeof botPayoutRowSchema>;

export const botPayoutListSchema = z.object({
	/** The bot may send: switched on and past the start date. */
	enabled: z.boolean(),
	items: z.array(botPayoutRowSchema),
	maxRefined: z.number().int(),
	/** Never before this moment, whatever the switch says. */
	notBefore: z.iso.datetime(),
});
export type BotPayoutList = z.infer<typeof botPayoutListSchema>;
