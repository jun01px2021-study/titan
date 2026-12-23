// Trade cases (#1253): the player's Steam trade hold before an order, the
// bot's escrow report, and the staff view of held, pending, reversed and
// failed trades. Mounted by ./tradebot.ts:
//
//   user   GET  /trade-hold              my Steam trade hold right now
//   bot    POST /bot/trades/escrow       { orderId, tradeOfferId, days? } (accepted offer is InEscrow)
//   admin  GET  /admin/trades?view=held|pending|reversed|failed&user=<user id>
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	currentUser,
	objectId,
	rateLimit,
	requireUser,
	validate,
} from "../lib/http";
import { describe } from "../lib/route-meta";
import type { TradebotConfig } from "../services/tradebot/config";
import {
	listTradeCases,
	recordEscrow,
	TRADE_CASE_VIEWS,
} from "../services/tradebot/trade-cases";
import { tradeHoldFor } from "../services/tradebot/trade-hold";

const tradeOfferId = z.string().regex(/^\d{1,20}$/, "Invalid trade offer id");
const tags = ["tradebot"];
const HOLD_STATES = ["clear", "held", "unknown"] as const;

const tradeHoldSchema = z.object({
	checkedAt: z.string(),
	/** Whole days Steam would hold a trade sent now (0 = instant). */
	days: z.number(),
	endsAt: z.string().nullable(),
	/** Why the hold is unknown (no trade link, no API key, Steam down). */
	reason: z.string().optional(),
	status: z.enum(HOLD_STATES),
});

const tradeCaseSchema = z.object({
	at: z.string().nullable(),
	code: z.string().nullable(),
	hold: z
		.object({
			checkedAt: z.string().nullable(),
			days: z.number(),
			endsAt: z.string().nullable(),
			status: z.enum(HOLD_STATES),
		})
		.nullable(),
	id: z.string(),
	message: z.string(),
	orderId: z.string().nullable(),
	owed: z.number(),
	payout: z.number(),
	product: z.string(),
	reason: z.string().nullable(),
	revoked: z.number(),
	status: z.string(),
	steamId: z.string(),
	tradeOfferId: z.string().nullable(),
	userId: z.string(),
});

/** GET /trade-hold: shown before an order, so the player knows before they trade. */
export function tradeHoldRoutes(config: TradebotConfig) {
	const routes = new Hono<AppEnv>();
	routes.get(
		"/",
		describe({
			response: z.object({ hold: tradeHoldSchema }),
			summary: "My Steam trade hold (escrow) for a trade with the bot",
			tags,
		}),
		requireUser,
		rateLimit({ key: "tradebot.trade-hold", max: 20, windowMs: 15 * 60_000 }),
		async (c) => {
			const hold = await tradeHoldFor(currentUser(c).id, config);
			return c.json({ hold });
		}
	);
	return routes;
}

/** Signed bot routes (behind the bot auth of ./tradebot.ts). */
export const botTradeRoutes = new Hono<AppEnv>();

botTradeRoutes.post(
	"/escrow",
	describe({
		response: z.object({ marked: z.boolean() }),
		summary: "The bot's accepted offer is in escrow on Steam",
		tags,
	}),
	validate(
		"json",
		z.object({
			days: z.number().int().min(0).max(30).optional(),
			orderId: objectId,
			tradeOfferId,
		})
	),
	async (c) => {
		const input = c.req.valid("json");
		const result = await recordEscrow(input);
		c.get("log").set({
			tradebot: { action: "bot.escrow", ...input, ...result },
		});
		return c.json(result);
	}
);

/** Staff routes (behind the admin role of ./tradebot.ts). */
export const adminTradeRoutes = new Hono<AppEnv>();

adminTradeRoutes.get(
	"/",
	describe({
		response: z.object({
			cases: z.array(tradeCaseSchema),
			view: z.enum(TRADE_CASE_VIEWS),
		}),
		summary: "Held, pending, reversed and failed bot trades",
		tags,
	}),
	validate(
		"query",
		z.object({
			/** Only the trades of this player. */
			user: objectId.optional(),
			view: z.enum(TRADE_CASE_VIEWS).optional(),
		})
	),
	async (c) => {
		const { user, view } = c.req.valid("query");
		return c.json(await listTradeCases(view ?? "held", user));
	}
);
