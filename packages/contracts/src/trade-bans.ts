// Trade bans (#1695): a player who may play and chat, but not trade. Apart
// from a server ban: it has its own reason, end date and one appeal. While it
// lasts nothing moves between the player and anyone else (trades, Marketplace,
// buy orders, gifts, giveaways, coinflips, bounties, duels and jackpots for
// credits, workshop contracts, the lottery pot) and they can not post on the
// Trade Outpost. What they own stays theirs, and they can always take back what
// they put up. From before the ban: their giveaway entries leave the draw, a
// Secret Santa parcel for them stays closed and goes back to its giver in the
// end, and a bounty they placed waits until the ban is over.
//
// Shared by the API (/api/admin/users/:id/trade-bans, /api/admin/trade-bans,
// /api/me/trade-ban), the staff console and the player's own page.
import { z } from "zod";

/** The player's own page: why, until when, and the appeal. */
export const TRADE_BAN_PATH = "/trade-ban";

/** `403` of every refused trade while the caller has a trade ban. */
export const TRADE_BANNED_CODE = "TRADE_BANNED";

export const TRADE_BAN_LIMITS = {
	maxAnswer: 1000,
	/** Ten years; longer is a permanent ban. */
	maxDays: 3650,
	maxMessage: 2000,
	maxReason: 300,
	minAnswer: 3,
	minMessage: 20,
	minReason: 3,
	/** Rows of the staff list per page. */
	pageSize: 25,
} as const;

export const TRADE_BAN_APPEAL_STATUSES = [
	"open",
	"accepted",
	"declined",
] as const;
export type TradeBanAppealStatus = (typeof TRADE_BAN_APPEAL_STATUSES)[number];

/** The staff list: appeals to answer, bans in force, bans that are over. */
export const TRADE_BAN_LISTS = ["appeals", "active", "ended"] as const;
export type TradeBanList = (typeof TRADE_BAN_LISTS)[number];

/** POST /api/admin/users/:id/trade-bans. */
export const tradeBanInputSchema = z.object({
	/** Null is a ban without an end. */
	days: z.number().int().min(1).max(TRADE_BAN_LIMITS.maxDays).nullable(),
	reason: z
		.string()
		.trim()
		.min(TRADE_BAN_LIMITS.minReason)
		.max(TRADE_BAN_LIMITS.maxReason),
});
export type TradeBanInput = z.infer<typeof tradeBanInputSchema>;

/** POST /api/admin/trade-bans/:id/appeal: accepting it lifts the ban. */
export const tradeBanAnswerSchema = z.object({
	accept: z.boolean(),
	/** The player reads this. */
	answer: z
		.string()
		.trim()
		.min(TRADE_BAN_LIMITS.minAnswer)
		.max(TRADE_BAN_LIMITS.maxAnswer),
});
export type TradeBanAnswer = z.infer<typeof tradeBanAnswerSchema>;

/** POST /api/me/trade-ban/appeal: once per ban. */
export const tradeBanAppealSchema = z.object({
	message: z
		.string()
		.trim()
		.min(TRADE_BAN_LIMITS.minMessage)
		.max(TRADE_BAN_LIMITS.maxMessage),
});
export type TradeBanAppealInput = z.infer<typeof tradeBanAppealSchema>;

const ownAppealSchema = z.object({
	answer: z.string().nullable(),
	decidedAt: z.string().nullable(),
	message: z.string(),
	sentAt: z.string(),
	status: z.enum(TRADE_BAN_APPEAL_STATUSES),
});

/** What the player sees of their own trade ban: no staff names. */
export const ownTradeBanSchema = z.object({
	appeal: ownAppealSchema.nullable(),
	createdAt: z.string(),
	/** Null is a ban without an end. */
	expiresAt: z.string().nullable(),
	id: z.string(),
	reason: z.string(),
});
export type OwnTradeBan = z.infer<typeof ownTradeBanSchema>;

/** GET /api/me/trade-ban: the ban in force, or null. */
export const ownTradeBanResponse = z.object({
	ban: ownTradeBanSchema.nullable(),
	canAppeal: z.boolean(),
});
export type OwnTradeBanResponse = z.infer<typeof ownTradeBanResponse>;

const tradeBanPerson = z.object({
	avatar: z.string().nullable(),
	id: z.string(),
	name: z.string(),
	steamId: z.string().nullable(),
});

export const tradeBanSchema = ownTradeBanSchema.extend({
	active: z.boolean(),
	appeal: ownAppealSchema
		.extend({ decidedBy: tradeBanPerson.nullable() })
		.nullable(),
	/** The viewer may lift it and answer its appeal. */
	canDecide: z.boolean(),
	givenBy: tradeBanPerson.nullable(),
	liftedAt: z.string().nullable(),
	liftedBy: tradeBanPerson.nullable(),
	liftReason: z.string().nullable(),
});
export type TradeBanView = z.infer<typeof tradeBanSchema>;

/** GET /api/admin/users/:id/trade-bans, newest first. */
export const tradeBansResponse = z.object({
	/** The viewer may give this player a trade ban now. */
	canGive: z.boolean(),
	items: z.array(tradeBanSchema),
});
export type TradeBansResponse = z.infer<typeof tradeBansResponse>;

export const tradeBanRowSchema = tradeBanSchema.extend({
	player: tradeBanPerson,
});
export type TradeBanRow = z.infer<typeof tradeBanRowSchema>;

/** GET /api/admin/trade-bans, newest first. */
export const tradeBanListResponse = z.object({
	items: z.array(tradeBanRowSchema),
	nextCursor: z.string().nullable(),
});
export type TradeBanListResponse = z.infer<typeof tradeBanListResponse>;

export const tradeBanGivenResponse = z.object({
	id: z.string(),
	ok: z.literal(true),
});
export type TradeBanGivenResponse = z.infer<typeof tradeBanGivenResponse>;

export const tradeBanDoneResponse = z.object({ ok: z.literal(true) });
export type TradeBanDoneResponse = z.infer<typeof tradeBanDoneResponse>;
