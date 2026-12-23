// /api/market trade reputation (#1695): rating a finished trade, and the
// scores and ratings the site shows. Mounted by ../market.ts.
//
//   POST /trades/:id/rating       rate the other side, once per trade
//   GET  /reputation?players=     scores of up to 50 players (public)
//   GET  /reputation/:steamId     one player's score and latest ratings
import { steamId64Schema } from "@hype/contracts/tf2-shared/ids";
import {
	playerReputationSchema,
	reputationsSchema,
	tradeRatingDoneSchema,
	tradeRatingInputSchema,
} from "@hype/contracts/trade-reputation";
import {
	REPUTATION_PLAYERS_MAX,
	TRADE_RATING,
} from "@hype/contracts/trade-reputation-limits";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	cacheFor,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { cleanText } from "../../lib/sanitize";
import { rateTrade } from "../../services/market/trade-ratings";
import {
	playerReputation,
	readReputations,
} from "../../services/market/trade-reputation";
import { viewerOf } from "../social/context";
import { actorOf, idParam } from "./shared";

/** 17 digits and a comma for each id. */
const PLAYERS_LENGTH = REPUTATION_PLAYERS_MAX * 18;

export const marketReputationRoutes = new Hono<AppEnv>()
	.post(
		"/trades/:id/rating",
		describe({
			errors: [
				{ code: "TRADE_BANNED", status: 403 },
				{ code: "NOT_FOUND", status: 404 },
				{ code: "ALREADY_RATED", status: 409 },
				{ code: "NOT_RATABLE", status: 409 },
				{ code: "RATING_CLOSED", status: 409 },
			],
			response: tradeRatingDoneSchema,
			summary: "Rate the other side of a finished trade (once per trade)",
		}),
		requireUser,
		rateLimit({ key: "market.trade-rating", max: 20, windowMs: 60_000 }),
		idempotent(),
		validate("param", idParam),
		validate("json", tradeRatingInputSchema),
		async (c) => {
			const { comment, value } = c.req.valid("json");
			await rateTrade(actorOf(c), c.req.valid("param").id, {
				comment: cleanText(comment, TRADE_RATING.maxComment),
				value,
			});
			return c.json({ ok: true as const });
		}
	)
	.get(
		"/reputation",
		describe({
			response: reputationsSchema,
			summary: `Trade score and finished trades by SteamID64, for up to ${REPUTATION_PLAYERS_MAX} players (comma-separated); players without a profile are left out`,
		}),
		validate(
			"query",
			z.object({
				players: z
					.string()
					.max(PLAYERS_LENGTH)
					.default("")
					.transform((s) => s.split(",").filter(Boolean))
					.pipe(z.array(steamId64Schema).max(REPUTATION_PLAYERS_MAX)),
			})
		),
		async (c) => {
			cacheFor(c, 60);
			return c.json(await readReputations(c.req.valid("query").players));
		}
	)
	.get(
		"/reputation/:steamId",
		describe({
			errors: [{ code: "NOT_FOUND", status: 404 }],
			response: playerReputationSchema,
			summary:
				"A player's trade score and latest ratings; the ratings are hidden with a private inventory",
		}),
		validate("param", z.object({ steamId: steamId64Schema })),
		validate("query", z.object({ cursor: z.string().max(512).optional() })),
		async (c) =>
			c.json(
				await playerReputation(
					c.req.valid("param").steamId,
					viewerOf(c),
					c.req.valid("query").cursor
				)
			)
	);
