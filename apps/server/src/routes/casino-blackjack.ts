// Work package: casino. Blackjack (#848), mounted at /api/casino/blackjack
// before /api/casino, behind the 18+ gate of every /api/casino route. Behind
// the flag `blackjack`: while it is off every route here answers 404, but for
// admins, who try the game out. The rules are in
// @hype/contracts/blackjack-rules, the money in ../services/casino/blackjack.ts.
import {
	blackjackHistorySchema,
	blackjackMoveSchema,
	blackjackOwnRoundsSchema,
	blackjackTableQuerySchema,
	blackjackVerificationSchema,
	blackjackViewSchema,
	placeBlackjackBetSchema,
} from "@hype/contracts/blackjack";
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
import { makeMove, placeBet } from "../services/casino/blackjack";
import {
	getHistory,
	getOwnRounds,
	getTable,
	verifyRound,
} from "../services/casino/blackjack-views";

const pageQuery = cursorQuerySchema.extend({
	limit: z.coerce.number().int().min(1).max(50).default(20),
});
const historyQuery = pageQuery.extend(blackjackTableQuerySchema.shape);
const hashQuery = z.object({
	hash: z
		.string()
		.trim()
		.regex(/^[a-f0-9]{64}$/iu, "Invalid hash")
		.transform((hash) => hash.toLowerCase()),
});

const betLimit = rateLimit({
	key: "casino.blackjack.bet",
	max: 40,
	windowMs: 60_000,
});
const moveLimit = rateLimit({
	key: "casino.blackjack.move",
	max: 120,
	windowMs: 60_000,
});

export const casinoBlackjackRoutes = new Hono<AppEnv>()
	.use("*", requireFlagOrStaff("blackjack"))
	.get(
		"/",
		describe({
			response: blackjackViewSchema,
			summary:
				"A blackjack table: the open round with the cards that lie open, the round before it, and where the caller sits",
		}),
		validate("query", blackjackTableQuerySchema),
		async (c) =>
			c.json(
				await getTable(c.req.valid("query").table, c.get("user")?.id ?? null)
			)
	)
	.get(
		"/history",
		describe({
			response: blackjackHistorySchema,
			summary: "Rounds of a table that are over, newest first",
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
			response: blackjackOwnRoundsSchema,
			summary: "The rounds the caller sat in, with every hand and what it paid",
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
			response: blackjackVerificationSchema,
			summary: "The deck and the seeds of a round that is over, by its hash",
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
			response: blackjackViewSchema,
			summary:
				"Bet Lucky Coins on the open round and take a seat; the first bet starts the clock",
		}),
		requireUser,
		betLimit,
		idempotent(),
		validate("json", placeBlackjackBetSchema),
		async (c) => {
			const input = c.req.valid("json");
			const { id } = currentUser(c);
			await placeBet(id, input);
			return c.json(await getTable(input.table, id));
		}
	)
	.post(
		"/moves",
		describe({
			errors: [
				{ code: "INSUFFICIENT", status: 400 },
				{ code: "MOVE_NOT_ALLOWED", status: 400 },
				{ code: "TURN_OVER", status: 409 },
			],
			response: blackjackViewSchema,
			summary:
				"Hit, stand, double, split or answer the insurance question; double, split and insurance cost Lucky Coins",
		}),
		requireUser,
		moveLimit,
		idempotent(),
		validate("json", blackjackMoveSchema),
		async (c) => {
			const input = c.req.valid("json");
			const { id } = currentUser(c);
			await makeMove(id, input);
			return c.json(await getTable(input.table, id));
		}
	);
