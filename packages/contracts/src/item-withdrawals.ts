// TF2 items for gems (/bank/withdraw): what the bot has to give, at which
// price, the order of picked items, and how far its delivery is. Shared by the
// API server and the web app. A price is the item's usual trade value
// (./tf2-trading/item-price) at the gems one refined costs to withdraw.
import { z } from "zod";

import { itemSpecSchema, tf2ClassSchema } from "./tf2-trading/item-spec";
import { catalogKindSchema } from "./tf2-trading/items";

/** Most items one withdrawal may hold. */
export const MAX_WITHDRAW_ITEMS = 50;

/** One kind of item in stock: copies that look and cost the same are one row. */
export const withdrawItemSchema = z.object({
	/** Copies a player can order now. */
	available: z.number().int().positive(),
	/** Empty for items no class equips (keys, metal, tools). */
	classes: z.array(tf2ClassSchema),
	/** For one copy, the delivery included. */
	gems: z.number().int().positive(),
	iconUrl: z.string(),
	/** Names the row in an order. */
	key: z.string(),
	kind: catalogKindSchema,
	name: z.string(),
	/** What one copy is worth in scrap: nine are one refined. */
	scrap: z.number().positive(),
	spec: itemSpecSchema,
});
export type WithdrawItem = z.infer<typeof withdrawItemSchema>;

/**
 * open: the bot delivers. off: bot delivery is not open yet, so no order is
 * taken. offline: it is open, but the bot has not reported in just now.
 */
export const ITEM_DELIVERY_STATES = ["open", "off", "offline"] as const;
export type ItemDeliveryState = (typeof ITEM_DELIVERY_STATES)[number];

/** `GET /api/commerce/exchange/items` */
export const withdrawStockSchema = z.object({
	delivery: z.enum(ITEM_DELIVERY_STATES),
	items: z.array(withdrawItemSchema),
	/** The most one withdrawal may be worth, in refined. */
	maxRefined: z.number(),
	/** False when the bot's items cannot be read now: then `items` says nothing. */
	readable: z.boolean(),
});
export type WithdrawStock = z.infer<typeof withdrawStockSchema>;

/** `POST /api/commerce/exchange/withdraw-items` */
export const withdrawItemsRequestSchema = z.object({
	items: z
		.array(
			z.object({
				key: z.string().min(1).max(200),
				quantity: z.number().int().min(1).max(MAX_WITHDRAW_ITEMS),
			})
		)
		.min(1)
		.max(MAX_WITHDRAW_ITEMS)
		.refine(
			(lines) => new Set(lines.map((line) => line.key)).size === lines.length,
			"Each item goes in one line"
		)
		.refine(
			(lines) =>
				lines.reduce((sum, line) => sum + line.quantity, 0) <=
				MAX_WITHDRAW_ITEMS,
			`At most ${MAX_WITHDRAW_ITEMS} items at once`
		),
	/** The total the player saw, in gems: a higher one now is refused. */
	total: z.number().int().positive(),
});
export type WithdrawItemsRequest = z.infer<typeof withdrawItemsRequestSchema>;

/** One picked item of an order, with its price when it was ordered. */
export const exchangeOrderItemSchema = z.object({
	assetId: z.string(),
	classes: z.array(z.string()),
	gems: z.number().int(),
	iconUrl: z.string(),
	name: z.string(),
	/** TF2's quality number (6 is Unique). */
	quality: z.number().int(),
});
export type ExchangeOrderItem = z.infer<typeof exchangeOrderItemSchema>;

/**
 * Where an item withdrawal is, for its player. held: items and gems are put
 * aside. checking: staff look at it. sent: the trade offer waits on Steam.
 */
export const ITEM_ORDER_STEPS = [
	"held",
	"checking",
	"sent",
	"accepted",
	"returned",
] as const;
export type ItemOrderStep = (typeof ITEM_ORDER_STEPS)[number];

export const itemOrderDeliverySchema = z.object({
	/** Steam's id of the offer the player can open; null when there is none. */
	offerId: z.string().nullable(),
	/** Why the items stayed and the gems came back, in words for the player. */
	reason: z.string().nullable(),
	step: z.enum(ITEM_ORDER_STEPS),
});
export type ItemOrderDelivery = z.infer<typeof itemOrderDeliverySchema>;
