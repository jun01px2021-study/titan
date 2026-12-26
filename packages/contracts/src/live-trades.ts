// Live trades (/api/market/live-trades): request and response shapes shared
// by the server and the web app. Behind the flag `liveTrades`. The rules of
// the table are in ./live-trade-rules.ts and ./live-trade-machine.ts (no zod,
// client code imports those files).
//
// Credits are integer cents everywhere here. Times inside `trade` are
// milliseconds since 1970, on the server's clock (`now`).
import { z } from "zod";

import { LIVE_TRADE_CHAT_MAX, type TradeState } from "./live-trade-rules";
import { marketItemSchema, marketUserSchema } from "./market";
import { tradeTaxPercentSchema } from "./trade-tax";

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;
/** Lower case, as the database writes it: the rules compare ids as text. */
const objectId = z.string().regex(OBJECT_ID_RE, "Invalid id").toLowerCase();
const seatSchema = z.enum(["red", "blu"]);

/** The newest chat lines a table keeps. */
export const LIVE_TRADE_MESSAGES_KEPT = 200;
/** Players the invite page suggests. */
export const LIVE_TRADE_CANDIDATES = 24;
/** The page reports this often that the player is at the table. */
export const LIVE_TRADE_BEAT_MS = 5000;

/* -------------------------------- requests -------------------------------- */

/** A name, a SteamID64, a player id or a trade URL. */
export const liveTradeInviteSchema = z.object({
	player: z.string().trim().min(1, "Enter a player").max(300),
});
export type LiveTradeInviteBody = z.input<typeof liveTradeInviteSchema>;

const version = z.number().int().min(0);
const amount = z.number().int().min(0).max(1e12);

/** One press at the table. Ready and Confirm name the version the player saw. */
export const liveTradeActionSchema = z.discriminatedUnion("type", [
	z.object({ type: z.literal("accept") }),
	z.object({ type: z.literal("decline") }),
	z.object({ type: z.literal("cancel") }),
	z.object({ type: z.literal("unready") }),
	z.object({ type: z.literal("ready"), version }),
	z.object({ type: z.literal("confirm"), version }),
	z.object({ itemId: objectId, type: z.literal("add_item") }),
	z.object({ itemId: objectId, type: z.literal("remove_item") }),
	z.object({ amount, type: z.literal("set_credits") }),
	z.object({ amount, type: z.literal("set_gems") }),
]);
export type LiveTradeActionBody = z.infer<typeof liveTradeActionSchema>;

export const liveTradeMessageSchema = z.object({
	text: z.string().trim().min(1, "Write a message").max(LIVE_TRADE_CHAT_MAX),
});
export type LiveTradeMessageBody = z.input<typeof liveTradeMessageSchema>;

export const liveTradeBeatSchema = z.object({
	/** What the player is doing; `away` when the page is not on screen. */
	presence: z.enum(["here", "picking", "typing", "away"]),
});
export type LiveTradeBeatBody = z.infer<typeof liveTradeBeatSchema>;

/* -------------------------------- responses ------------------------------- */

/** A player at the table: the market user plus what the safety notes need. */
export const tradePlayerSchema = z.object({
	...marketUserSchema.shape,
	/** When the account first signed in (ISO). Drives the "joined 2 days ago" note. */
	joinedAt: z.string(),
	/** Trades this player finished, offers and live trades together. */
	tradesCompleted: z.number(),
});
export type TradePlayer = z.infer<typeof tradePlayerSchema>;

/** Where an item's estimated value comes from, best first. */
export const valueSourceSchema = z.enum(["sales", "listing", "shop"]);
export type ValueSource = z.infer<typeof valueSourceSchema>;

/** One inventory item as the table needs it. */
export const tradeItemSchema = z.object({
	inventoryItemId: z.string(),
	item: marketItemSchema,
	/** Why it can't be traded, shown on the tile ("Medals stay with you"). */
	lockReason: z.string().optional(),
	tradable: z.boolean(),
	/** Estimated value in cents, null when the market has no price for it. */
	value: z.number().nullable(),
	valueSource: valueSourceSchema.nullable(),
});
export type TradeItem = z.infer<typeof tradeItemSchema>;

/** A line of the table's chat. */
export const tradeMessageSchema = z.object({
	at: z.number(),
	id: z.string(),
	seat: seatSchema,
	text: z.string(),
});
export type TradeMessage = z.infer<typeof tradeMessageSchema>;

/** The viewer's spendable balance. The other player's balance is never sent. */
export const tradeBalanceSchema = z.object({
	/** Cents. */
	credits: z.number(),
	gems: z.number(),
});
export type TradeBalance = z.infer<typeof tradeBalanceSchema>;

const offerShape = {
	credits: z.number(),
	gems: z.number(),
	items: z.array(z.string()),
};
const sideSchema = z.object({
	...offerShape,
	confirmed: z.boolean(),
	goneAt: z.number().nullable(),
	presence: z.enum(["here", "picking", "typing", "away", "gone"]),
	ready: z.boolean(),
	sawAtReady: z.object(offerShape).nullable(),
});
const eventBase = {
	at: z.number(),
	id: z.number(),
	seat: seatSchema.nullable(),
};
const eventSchema = z.union([
	z.object({
		...eventBase,
		itemId: z.string(),
		kind: z.enum([
			"item_added",
			"item_changed",
			"item_removed",
			"item_unavailable",
		]),
	}),
	z.object({
		...eventBase,
		from: z.number(),
		kind: z.enum(["credits", "gems"]),
		to: z.number(),
	}),
	z.object({
		...eventBase,
		kind: z.enum(["joined", "ready", "unready", "confirmed", "gone", "back"]),
	}),
	z.object({
		...eventBase,
		kind: z.literal("ready_cleared"),
		wasReady: z.array(seatSchema),
	}),
]);

export const tradeStateSchema = z.object({
	createdAt: z.number(),
	end: z
		.object({
			by: seatSchema.nullable(),
			itemId: z.string().optional(),
			reason: z.enum([
				"declined",
				"invite_expired",
				"cancelled",
				"gone",
				"timed_out",
				"item_unavailable",
			]),
		})
		.nullable(),
	endedAt: z.number().nullable(),
	events: z.array(eventSchema),
	lastActivityAt: z.number(),
	phase: z.enum(["invited", "open", "review", "completed", "ended"]),
	reviewAt: z.number().nullable(),
	sides: z.object({ blu: sideSchema, red: sideSchema }),
	version: z.number(),
}) satisfies z.ZodType<TradeState>;

/** One table as the viewer sees it. */
export const liveTradeSchema = z.object({
	balance: tradeBalanceSchema,
	id: z.string(),
	/** Every item either side has or had on the table that still can be shown. */
	items: z.array(tradeItemSchema),
	messages: z.array(tradeMessageSchema),
	/** The server's clock when it answered. */
	now: z.number(),
	players: z.object({ blu: tradePlayerSchema, red: tradePlayerSchema }),
	/** The number both players see. The finished trade keeps it in the history. */
	ref: z.string(),
	/** Grows with every change of the table. */
	rev: z.number(),
	/** Tax on the credits and gems, paid by who receives them (#147). */
	taxPercent: tradeTaxPercentSchema,
	trade: tradeStateSchema,
	you: seatSchema,
});
export type LiveTrade = z.infer<typeof liveTradeSchema>;

export const liveTradeInventorySchema = z.object({
	items: z.array(tradeItemSchema),
});
export type LiveTradeInventory = z.infer<typeof liveTradeInventorySchema>;

/** A player who can be invited from the trading page. */
export const inviteCandidateSchema = z.object({
	/** They sit at another table right now. */
	busy: z.boolean(),
	/** What they are doing ("Online", "In a trade"). */
	note: z.string(),
	user: tradePlayerSchema,
});
export type InviteCandidate = z.infer<typeof inviteCandidateSchema>;

/** An invite that waits for the viewer's answer. */
export const liveTradeInviteViewSchema = z.object({
	createdAt: z.number(),
	from: tradePlayerSchema,
	id: z.string(),
});
export type LiveTradeInvite = z.infer<typeof liveTradeInviteViewSchema>;

/** What waits for the viewer: their own table, and the invites they got. */
export const liveTradeStatusSchema = z.object({
	/** The table the viewer sits at, or the invite they sent. */
	current: z.object({ id: z.string(), partner: tradePlayerSchema }).nullable(),
	invites: z.array(liveTradeInviteViewSchema),
	now: z.number(),
});
export type LiveTradeStatus = z.infer<typeof liveTradeStatusSchema>;

export const liveTradeCandidatesSchema = z.object({
	candidates: z.array(inviteCandidateSchema),
});
export type LiveTradeCandidates = z.infer<typeof liveTradeCandidatesSchema>;

export const liveTradeCreatedSchema = z.object({ id: z.string() });
export type LiveTradeCreated = z.infer<typeof liveTradeCreatedSchema>;

export const liveTradeBeatAnswerSchema = z.object({
	now: z.number(),
	/** The table's newest revision: a page that shows an older one loads again. */
	rev: z.number(),
});
export type LiveTradeBeatAnswer = z.infer<typeof liveTradeBeatAnswerSchema>;
