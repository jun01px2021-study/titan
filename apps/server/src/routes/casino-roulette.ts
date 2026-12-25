// Work package: casino. Roulette (#848), mounted at /api/casino/roulette before
// /api/casino, behind the 18+ gate of every /api/casino route. Behind the flag
// `roulette`: while it is off every route here answers 404, but for admins, who
// try the game out. The rules are in @hype/contracts/roulette-rules, the money
// in ../services/casino/roulette.ts.
import {
	placeRouletteBetsSchema,
	rouletteHistorySchema,
	rouletteSeatsSchema,
	rouletteTableQuerySchema,
	rouletteVerificationSchema,
	rouletteViewSchema,
} from "@hype/contracts/roulette";
import { cursorQuerySchema } from "@hype/db/lib/pagination";
import { Hono } from "hono";
import { z } from "zod";

import { requireFlagOrStaff } from "../lib/flags";
import {
	type AppEnv,
	cacheFor,
	currentUser,
	notFound,
	rateLimit,
	requireUser,
	validate,
} from "../lib/http";
import { idempotent } from "../lib/idempotency";
import { describe } from "../lib/route-meta";
import { placeBets } from "../services/casino/roulette";
import {
	getHistory,
	getOwnRounds,
	getTable,
	verifyRound,
} from "../services/casino/roulette-views";

const pageQuery = cursorQuerySchema.extend({
	limit: z.coerce.number().int().min(1).max(50).default(20),
});
const historyQuery = pageQuery.extend(rouletteTableQuerySchema.shape);
const hashQuery = z.object({
	hash: z
		.string()
		.trim()
		.regex(/^[a-f0-9]{64}$/iu, "Invalid hash")
		.transform((hash) => hash.toLowerCase()),
});

const betLimit = rateLimit({
	key: "casino.roulette.bet",
	max: 40,
	windowMs: 60_000,
});

export const casinoRouletteRoutes = new Hono<AppEnv>()
	.use("*", requireFlagOrStaff("roulette"))
	.get(
		"/",
		describe({
			response: rouletteViewSchema,
			summary:
				"A roulette table: the open round, the last pockets and the caller's own bets",
		}),
		validate("query", rouletteTableQuerySchema),
		async (c) =>
			c.json(
				await getTable(c.req.valid("query").table, c.get("user")?.id ?? null)
			)
	)
	.get(
		"/history",
		describe({
			response: rouletteHistorySchema,
			summary: "Rounds of a table that were spun, newest first",
		}),
		validate("query", historyQuery),
		async (c) => {
			const { cursor, limit, table } = c.req.valid("query");
			return c.json(await getHistory(table, cursor, limit));
		}
	)
	.get(
		"/mine",
		describe({
			response: rouletteSeatsSchema,
			summary: "The rounds the caller bet on, with every bet and what it paid",
		}),
		requireUser,
		validate("query", pageQuery),
		async (c) => {
			const { cursor, limit } = c.req.valid("query");
			return c.json(await getOwnRounds(currentUser(c).id, cursor, limit));
		}
	)
	.get(
		"/verify",
		describe({
			response: rouletteVerificationSchema,
			summary: "The seeds of a round that was spun, found by its hash",
		}),
		validate("query", hashQuery),
		async (c) => {
			const result = await verifyRound(c.req.valid("query").hash);
			if (!result) {
				throw notFound("The round has either not yet ended or does not exist.");
			}
			cacheFor(c, 300);
			return c.json(result);
		}
	)
	.post(
		"/bets",
		describe({
			errors: [
				{ code: "BET_LIMIT", status: 400 },
				{ code: "INSUFFICIENT", status: 400 },
				{ code: "CLOSED", status: 409 },
				{ code: "TABLE_FULL", status: 409 },
			],
			response: rouletteViewSchema,
			summary:
				"Put Lucky Coins on the board of the open round; the first bet starts the clock",
		}),
		requireUser,
		betLimit,
		idempotent(),
		validate("json", placeRouletteBetsSchema),
		async (c) => {
			const input = c.req.valid("json");
			const { id } = currentUser(c);
			await placeBets(id, input);
			return c.json(await getTable(input.table, id));
		}
	);
