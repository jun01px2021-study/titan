// Work package: tradebot — gem withdrawals sent by the bot. Switched off until
// TRADEBOT_PAYOUTS_ENABLED is set and the start date has passed; staff deliver
// by hand until then. Mounted by ./tradebot.ts, behind the bot's signed auth
// and the staff role.
import {
	BOT_PAYOUT_STATES,
	botPayoutLeftoverSchema,
	botPayoutListSchema,
	botPayoutOpenSchema,
	botPayoutOrderSchema,
} from "@hype/contracts/bot-exchange";
import { Hono } from "hono";
import { z } from "zod";

import { requireFreshSignIn } from "../lib/fresh-sign-in";
import {
	type AppEnv,
	currentUser,
	objectId,
	rateLimit,
	validate,
} from "../lib/http";
import { idempotent } from "../lib/idempotency";
import { describe } from "../lib/route-meta";
import { staffActorOf } from "../lib/staff-audit";
import type { TradebotConfig } from "../services/tradebot/config";
import {
	claimPayout,
	listLeftoverOffers,
	listOpenPayouts,
	payoutReady,
	recordPayoutActive,
	recordPayoutSent,
	releasePayout,
	settlePayout,
} from "../services/tradebot/payouts";
import {
	adminListPayouts,
	approvePayout,
	takeBackPayout,
} from "../services/tradebot/payouts-admin";

const digits = /^\d{1,20}$/;
const offerId = z.string().regex(digits, "Invalid trade offer id");
const assetId = z.string().regex(digits, "Invalid asset id");
const tradeId = z.string().regex(digits, "Invalid trade id");
const reason = z.string().regex(/^[A-Z_]{2,40}$/, "Invalid reason");
const idParam = z.object({ id: objectId });
const tags = ["tradebot"];

/* ------------------------------ bot (signed) ------------------------------ */

export function botPayoutRoutes(config: TradebotConfig) {
	const routes = new Hono<AppEnv>();

	routes.get(
		"/open",
		describe({
			response: z.object({ payouts: z.array(botPayoutOpenSchema) }),
			summary: "Withdrawals the bot has to finish",
			tags,
		}),
		async (c) => c.json({ payouts: await listOpenPayouts() })
	);

	routes.get(
		"/leftovers",
		describe({
			response: z.object({ offers: z.array(botPayoutLeftoverSchema) }),
			summary: "Offers that pay no withdrawal and must not stay open",
			tags,
		}),
		async (c) => c.json({ offers: await listLeftoverOffers() })
	);

	routes.post(
		"/claim",
		describe({
			errors: [
				{
					code: "PAYOUT_BUSY",
					description: "Another withdrawal is still being sent",
					status: 409,
				},
			],
			response: z.object({ payout: botPayoutOrderSchema.nullable() }),
			summary: "Take the next approved withdrawal (null while switched off)",
			tags,
		}),
		async (c) => {
			const payout = await claimPayout(config);
			if (payout) {
				c.get("log").set({
					tradebot: {
						action: "bot.payout.claim",
						orderId: payout.orderId,
						refined: payout.refined,
					},
				});
			}
			return c.json({ payout });
		}
	);

	routes.post(
		"/ready",
		describe({
			response: z.object({ ready: z.boolean() }),
			summary: "Whether the bot may make the offer of a claimed withdrawal now",
			tags,
		}),
		validate("json", z.object({ orderId: objectId })),
		async (c) => c.json(await payoutReady(c.req.valid("json").orderId, config))
	);

	routes.post(
		"/sent",
		describe({
			errors: [
				{
					code: "PAYOUT_MISMATCH",
					description: "The offer does not hold what the withdrawal says",
					status: 409,
				},
			],
			response: z.object({ recorded: z.literal(true) }),
			summary: "Record the Steam offer of a claimed withdrawal",
			tags,
		}),
		validate(
			"json",
			z.object({
				assetIds: z.array(assetId).min(1).max(1000),
				orderId: objectId,
				tradeOfferId: offerId,
			})
		),
		async (c) => {
			const input = c.req.valid("json");
			const result = await recordPayoutSent(input);
			c.get("log").set({
				tradebot: {
					action: "bot.payout.sent",
					items: input.assetIds.length,
					orderId: input.orderId,
					tradeOfferId: input.tradeOfferId,
				},
			});
			return c.json(result);
		}
	);

	routes.post(
		"/active",
		describe({
			response: z.object({ notified: z.boolean() }),
			summary: "The offer was confirmed; tell the player",
			tags,
		}),
		validate("json", z.object({ orderId: objectId, tradeOfferId: offerId })),
		async (c) => c.json(await recordPayoutActive(c.req.valid("json")))
	);

	routes.post(
		"/settle",
		describe({
			response: z.object({
				duplicate: z.boolean(),
				state: z.enum(BOT_PAYOUT_STATES),
			}),
			summary: "Final state of a withdrawal's offer: delivered or refunded",
			tags,
		}),
		validate(
			"json",
			z.discriminatedUnion("result", [
				z.object({
					orderId: objectId,
					result: z.literal("delivered"),
					tradeId,
					tradeOfferId: offerId,
					// Only a Complete exchange (ETradeStatus 3) is a delivery.
					tradeStatus: z.literal(3),
				}),
				z.object({
					orderId: objectId,
					reason,
					result: z.literal("failed"),
					tradeOfferId: offerId,
				}),
			])
		),
		async (c) => {
			const input = c.req.valid("json");
			const result = await settlePayout(input);
			c.get("log").set({
				tradebot: { action: "bot.payout.settle", ...input, ...result },
			});
			return c.json(result);
		}
	);

	routes.post(
		"/release",
		describe({
			response: z.object({ state: z.enum(BOT_PAYOUT_STATES) }),
			summary: "Give up a withdrawal: refund it or leave it to staff",
			tags,
		}),
		validate(
			"json",
			z.object({
				offerIds: z.array(offerId).max(50).optional(),
				orderId: objectId,
				reason,
			})
		),
		async (c) => {
			const input = c.req.valid("json");
			const result = await releasePayout(input);
			c.get("log").set({
				tradebot: { action: "bot.payout.release", ...input, ...result },
			});
			c.get("log").setLevel("warn");
			return c.json(result);
		}
	);

	return routes;
}

/* ---------------------------------- admin --------------------------------- */

export function adminPayoutRoutes(config: TradebotConfig) {
	const routes = new Hono<AppEnv>();
	const limit = rateLimit({
		key: "tradebot.payout",
		max: 60,
		windowMs: 60_000,
	});

	routes.get(
		"/",
		describe({
			response: botPayoutListSchema,
			summary: "Gem withdrawals and what the bot did for them",
			tags,
		}),
		async (c) =>
			c.json(
				await adminListPayouts(config, new Date(), String(currentUser(c).id))
			)
	);

	routes.post(
		"/:id/approve",
		describe({
			errors: [
				{
					code: "PAYOUT_OWN",
					description: "Another admin has to approve it",
					status: 403,
				},
				{
					code: "REAUTH_REQUIRED",
					description: "Needs a Steam sign-in from the last 10 minutes",
					status: 403,
				},
				{
					code: "PAYOUTS_OFF",
					description: "The bot does not send withdrawals yet",
					status: 503,
				},
			],
			response: z.object({ approved: z.boolean() }),
			summary: "Let the bot send one withdrawal",
			tags,
		}),
		requireFreshSignIn,
		limit,
		idempotent(),
		validate("param", idParam),
		async (c) =>
			c.json(
				await approvePayout(c.req.valid("param").id, staffActorOf(c), config)
			)
	);

	routes.post(
		"/:id/take-back",
		describe({
			errors: [
				{
					code: "PAYOUT_BUSY",
					description: "The bot is working on it",
					status: 409,
				},
			],
			response: z.object({ state: z.enum(["none", "review"]) }),
			summary: "Take a withdrawal back from the bot",
			tags,
		}),
		limit,
		idempotent(),
		validate("param", idParam),
		async (c) =>
			c.json(await takeBackPayout(c.req.valid("param").id, staffActorOf(c)))
	);

	return routes;
}
