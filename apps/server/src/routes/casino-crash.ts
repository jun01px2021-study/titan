// Work package: casino. Crash (#155), mounted at /api/casino/crash before
// /api/casino, behind the 18+ gate of every /api/casino route. Behind the flag
// `crash`: while it is off every route here answers 404, except the cash-out,
// so nobody is held in a round that runs. The rules are in
// @hype/contracts/crash-rules, the money in ../services/casino/crash.ts and
// crash-cashout.ts.
import {
	crashCashOutSchema,
	crashHistorySchema,
	crashSeatsSchema,
	crashTableQuerySchema,
	crashVerificationSchema,
	crashViewSchema,
	placeCrashBetSchema,
} from "@hype/contracts/crash";
import { cursorQuerySchema } from "@hype/db/lib/pagination";
import { Hono } from "hono";
import { z } from "zod";

import { documentFlag, requireFlag } from "../lib/flags";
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
import { placeBet } from "../services/casino/crash";
import { cashOut } from "../services/casino/crash-cashout";
import {
	getHistory,
	getOwnRounds,
	getTable,
	verifyRound,
} from "../services/casino/crash-views";

const pageQuery = cursorQuerySchema.extend({
	limit: z.coerce.number().int().min(1).max(50).default(20),
});
const historyQuery = pageQuery.extend(crashTableQuerySchema.shape);
const hashQuery = z.object({
	hash: z
		.string()
		.trim()
		.regex(/^[a-f0-9]{64}$/iu, "Invalid hash")
		.transform((hash) => hash.toLowerCase()),
});

const betLimit = rateLimit({
	key: "casino.crash.bet",
	max: 40,
	windowMs: 60_000,
});
const cashOutLimit = rateLimit({
	key: "casino.crash.cash-out",
	max: 60,
	windowMs: 60_000,
});

export const casinoCrashRoutes = new Hono<AppEnv>()
	.use("/cash-out/*", documentFlag("crash"))
	.post(
		"/cash-out",
		describe({
			errors: [
				{ code: "CRASHED", status: 409 },
				{ code: "NO_BET", status: 409 },
				{ code: "NOT_STARTED", status: 409 },
				{ code: "ROUND_OVER", status: 409 },
			],
			response: crashViewSchema,
			summary:
				"Cash the caller's bet out of a running round at the multiplier of this moment, by the server's clock",
		}),
		requireUser,
		cashOutLimit,
		idempotent(),
		validate("json", crashCashOutSchema),
		async (c) => {
			const input = c.req.valid("json");
			const { id } = currentUser(c);
			await cashOut(id, input);
			return c.json(await getTable(input.table, id));
		}
	)
	.use("*", requireFlag("crash"))
	.get(
		"/",
		describe({
			response: crashViewSchema,
			summary:
				"A crash table: the open round with its takeoff, the last crash points and the caller's own bet",
		}),
		validate("query", crashTableQuerySchema),
		async (c) =>
			c.json(
				await getTable(c.req.valid("query").table, c.get("user")?.id ?? null)
			)
	)
	.get(
		"/history",
		describe({
			response: crashHistorySchema,
			summary: "Rounds of a table that crashed, newest first",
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
			response: crashSeatsSchema,
			summary:
				"The rounds the caller bet on, with the cash-out and what it paid",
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
			response: crashVerificationSchema,
			summary: "The seeds of a round that crashed, found by its hash",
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
				{ code: "ALREADY_IN", status: 409 },
				{ code: "CLOSED", status: 409 },
				{ code: "TABLE_FULL", status: 409 },
			],
			response: crashViewSchema,
			summary:
				"Bet Lucky Coins on the open round, with an automatic cash-out or none; the first bet starts the clock",
		}),
		requireUser,
		betLimit,
		idempotent(),
		validate("json", placeCrashBetSchema),
		async (c) => {
			const input = c.req.valid("json");
			const { id } = currentUser(c);
			await placeBet(id, input);
			return c.json(await getTable(input.table, id));
		}
	);
