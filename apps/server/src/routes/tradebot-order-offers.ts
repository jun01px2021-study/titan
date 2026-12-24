// The trade offers the bot sends for orders by itself. Switched off until
// TRADEBOT_ORDER_OFFERS_ENABLED is set; the player sends the items with the
// code until then. Mounted by ./tradebot.ts: three routes for the player, the
// rest behind the bot's signed auth.
import {
	botBackpackSchema,
	botOrderOfferJobSchema,
	botOrderOfferOpenSchema,
	botOrderOfferSchema,
} from "@hype/contracts/bot-exchange";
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
import { idempotent } from "../lib/idempotency";
import { describe } from "../lib/route-meta";
import { backpackFor } from "../services/tradebot/backpack-check";
import type { TradebotConfig } from "../services/tradebot/config";
import {
	claimOrderOffer,
	claimSentOffer,
	listOrderOffers,
	orderOfferReady,
	orderOfOffer,
	recordOrderOfferSent,
	releaseOrderOffer,
} from "../services/tradebot/order-offers";
import { requestBotOffer, sendItMyself } from "../services/tradebot/order-way";

const tradeOfferId = z.string().regex(/^\d{1,20}$/, "Invalid trade offer id");
const reason = z.string().regex(/^[A-Z_]{2,40}$/, "Invalid reason");
const idParam = z.object({ id: objectId });
const tags = ["tradebot"];
const orderAnswer = z.object({
	order: z.looseObject({
		botOffer: botOrderOfferSchema.nullable(),
		id: objectId,
	}),
});

/** /orders/:id/{offer,self} and /backpack */
export function orderOfferRoutes(config: TradebotConfig) {
	const routes = new Hono<AppEnv>();

	routes.get(
		"/backpack",
		describe({
			description:
				"Said before an order the bot sends an offer for: a private backpack, or too few items.",
			response: z.object({ backpack: botBackpackSchema }),
			summary: "Tradable keys and Refined Metal in my Steam backpack",
			tags,
		}),
		requireUser,
		rateLimit({ key: "tradebot.backpack", max: 30, windowMs: 15 * 60_000 }),
		async (c) => c.json({ backpack: await backpackFor(currentUser(c).id) })
	);

	routes.post(
		"/orders/:id/offer",
		describe({
			description:
				"Asks for the first offer, for a new one after the last is gone, or for one instead of sending the items with the code. While one is on its way or open, no second one is made.",
			response: orderAnswer,
			summary: "Let the bot send a trade offer for my order",
			tags,
		}),
		requireUser,
		rateLimit({ key: "tradebot.offer", max: 10, windowMs: 15 * 60_000 }),
		idempotent(),
		validate("param", idParam),
		async (c) => {
			const { id } = c.req.valid("param");
			const order = await requestBotOffer(currentUser(c).id, id, config);
			c.get("log").set({ tradebot: { action: "order.offer", orderId: id } });
			return c.json({ order });
		}
	);

	routes.post(
		"/orders/:id/self",
		describe({
			description:
				"The same order goes on with its code. The bot makes no offer for it and takes an open one back; if that one was accepted first, it still pays the order.",
			response: orderAnswer,
			summary: "Send the items for my order myself",
			tags,
		}),
		requireUser,
		rateLimit({ key: "tradebot.self", max: 10, windowMs: 15 * 60_000 }),
		idempotent(),
		validate("param", idParam),
		async (c) => {
			const { id } = c.req.valid("param");
			const order = await sendItMyself(currentUser(c).id, id, config);
			c.get("log").set({ tradebot: { action: "order.self", orderId: id } });
			return c.json({ order });
		}
	);

	return routes;
}

/** The bot's side of it, under /bot/order-offers. */
export function botOrderOfferRoutes(config: TradebotConfig) {
	const routes = new Hono<AppEnv>();

	routes.get(
		"/open",
		describe({
			response: z.object({ offers: z.array(botOrderOfferOpenSchema) }),
			summary: "Offers for orders the bot has to finish or take back",
			tags,
		}),
		async (c) => c.json({ offers: await listOrderOffers(config) })
	);

	routes.get(
		"/known/:tradeOfferId",
		describe({
			response: z.object({ orderId: objectId.nullable() }),
			summary: "The order the bot sent this offer for (null = none)",
			tags,
		}),
		validate("param", z.object({ tradeOfferId })),
		async (c) => c.json(await orderOfOffer(c.req.valid("param").tradeOfferId))
	);

	routes.post(
		"/claim",
		describe({
			response: z.object({ offer: botOrderOfferJobSchema.nullable() }),
			summary: "Take the next order that wants an offer (null while off)",
			tags,
		}),
		async (c) => {
			const offer = await claimOrderOffer(config);
			c.get("log").set({
				tradebot: { action: "bot.offer.claim", orderId: offer?.orderId },
			});
			return c.json({ offer });
		}
	);

	routes.post(
		"/:id/ready",
		describe({
			response: z.object({ ready: z.boolean() }),
			summary:
				"The order still wants the offer (asked right before it is sent)",
			tags,
		}),
		validate("param", idParam),
		async (c) => c.json(await orderOfferReady(c.req.valid("param").id, config))
	);

	routes.post(
		"/:id/sent",
		describe({
			response: z.object({ keep: z.boolean() }),
			summary: "The offer is on Steam (keep = false: take it back)",
			tags,
		}),
		validate("param", idParam),
		validate("json", z.object({ tradeOfferId })),
		async (c) => {
			const input = {
				orderId: c.req.valid("param").id,
				tradeOfferId: c.req.valid("json").tradeOfferId,
			};
			const result = await recordOrderOfferSent(input);
			c.get("log").set({
				tradebot: { action: "bot.offer.sent", ...input, ...result },
			});
			return c.json(result);
		}
	);

	routes.post(
		"/:id/accepted",
		describe({
			response: z.object({
				result: z.enum(["claimed", "wait", "extra", "released"]),
			}),
			summary: "The player accepted the bot's offer: it pays the order",
			tags,
		}),
		validate("param", idParam),
		validate("json", z.object({ tradeOfferId })),
		async (c) => {
			const input = {
				orderId: c.req.valid("param").id,
				tradeOfferId: c.req.valid("json").tradeOfferId,
			};
			const result = await claimSentOffer(input);
			c.get("log").set({
				tradebot: { action: "bot.offer.accepted", ...input, ...result },
			});
			if (result.result === "extra") {
				c.get("log").setLevel("warn");
			}
			return c.json(result);
		}
	);

	routes.post(
		"/:id/release",
		describe({
			response: z.object({ released: z.boolean() }),
			summary: "No offer was made, or it is gone without a payment",
			tags,
		}),
		validate("param", idParam),
		validate(
			"json",
			z.object({ reason, tradeOfferId: tradeOfferId.optional() })
		),
		async (c) => {
			const input = {
				orderId: c.req.valid("param").id,
				...c.req.valid("json"),
			};
			const result = await releaseOrderOffer(input);
			c.get("log").set({
				tradebot: { action: "bot.offer.release", ...input, ...result },
			});
			return c.json(result);
		}
	);

	return routes;
}
