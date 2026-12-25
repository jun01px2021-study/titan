// Work package: casino. Poker (#848), mounted at /api/casino/poker before
// /api/casino, behind the 18+ gate of every /api/casino route. Behind the flag
// `poker`: while it is off every route here answers 404, but for admins, who try
// the game out, and for the one that leaves a table with the coins on it. The
// rules are in
// @hype/contracts/poker-rules, the money in ../services/casino/poker-chairs.ts
// and poker-stacks.ts.
//
// The two cards of a player are in the answer of /cards, /mine and /verify/mine
// and in no other: those need a sign-in and are never kept by a cache.
import {
	pokerCardsSchema,
	pokerHistorySchema,
	pokerLeaveSchema,
	pokerMoveSchema,
	pokerOwnHandsSchema,
	pokerOwnVerificationSchema,
	pokerSitOutSchema,
	pokerSitSchema,
	pokerTableQuerySchema,
	pokerTopUpSchema,
	pokerVerificationSchema,
	pokerViewSchema,
} from "@hype/contracts/poker";
import { cursorQuerySchema } from "@hype/db/lib/pagination";
import { type Context, Hono } from "hono";
import { z } from "zod";

import { documentFlag, requireFlagOrStaff } from "../lib/flags";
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
import { makeMove } from "../services/casino/poker";
import { leave, sit, sitOut, topUp } from "../services/casino/poker-chairs";
import {
	getCards,
	getHistory,
	getOwnHands,
	getTable,
	verifyHand,
	verifyOwnHand,
} from "../services/casino/poker-views";

const pageQuery = cursorQuerySchema.extend({
	limit: z.coerce.number().int().min(1).max(50).default(20),
});
const historyQuery = pageQuery.extend(pokerTableQuerySchema.shape);
const hashQuery = z.object({
	hash: z
		.string()
		.trim()
		.regex(/^[a-f0-9]{64}$/iu, "Invalid hash")
		.transform((hash) => hash.toLowerCase()),
});

const chairLimit = rateLimit({
	key: "casino.poker.chair",
	max: 40,
	windowMs: 60_000,
});
const leaveLimit = rateLimit({
	key: "casino.poker.leave",
	max: 40,
	windowMs: 60_000,
});
const moveLimit = rateLimit({
	key: "casino.poker.move",
	max: 120,
	windowMs: 60_000,
});

/** For the hidden cards: no cache keeps them, whatever the default is. */
const keepPrivate = (c: Context<AppEnv>) =>
	c.header("Cache-Control", "private, no-store");

const notOver = () =>
	notFound("The hand has either not yet ended or does not exist.");

export const casinoPokerRoutes = new Hono<AppEnv>()
	// Before the flag: whoever has coins on a table can always take them home.
	.use("/leave/*", documentFlag("poker"))
	.post(
		"/leave",
		describe({
			response: pokerViewSchema,
			summary:
				"Leave a poker table with the Lucky Coins in front of the caller; a hand that runs is folded",
		}),
		requireUser,
		leaveLimit,
		idempotent(),
		validate("json", pokerLeaveSchema),
		async (c) => {
			const input = c.req.valid("json");
			const { id } = currentUser(c);
			await leave(id, input);
			return c.json(await getTable(input.table, id));
		}
	)
	.use("*", requireFlagOrStaff("poker"))
	.get(
		"/",
		describe({
			response: pokerViewSchema,
			summary:
				"A poker table: the hand that runs with the cards that lie open, the hand before it, and where the caller sits",
		}),
		validate("query", pokerTableQuerySchema),
		async (c) =>
			c.json(
				await getTable(c.req.valid("query").table, c.get("user")?.id ?? null)
			)
	)
	.get(
		"/cards",
		describe({
			response: pokerCardsSchema,
			summary:
				"The caller's own two cards in the hand that runs; empty when they are not in it",
		}),
		requireUser,
		validate("query", pokerTableQuerySchema),
		async (c) => {
			keepPrivate(c);
			return c.json(
				await getCards(currentUser(c).id, c.req.valid("query").table)
			);
		}
	)
	.get(
		"/history",
		describe({
			response: pokerHistorySchema,
			summary: "Hands of a table that are over, newest first",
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
			response: pokerOwnHandsSchema,
			summary:
				"The hands the caller was dealt in, once they are over, with their own cards and what they won",
		}),
		requireUser,
		validate("query", pageQuery),
		async (c) => {
			const { cursor, limit } = c.req.valid("query");
			keepPrivate(c);
			return c.json(await getOwnHands(currentUser(c).id, cursor, limit));
		}
	)
	.get(
		"/verify",
		describe({
			response: pokerVerificationSchema,
			summary:
				"The hash of every card in a hand that is over, and what opens the cards that were shown, by the hash of the hand",
		}),
		validate("query", hashQuery),
		async (c) => {
			const result = await verifyHand(c.req.valid("query").hash);
			if (!result) {
				throw notOver();
			}
			cacheFor(c, 300);
			return c.json(result);
		}
	)
	.get(
		"/verify/mine",
		describe({
			response: pokerOwnVerificationSchema,
			summary:
				"What opens the caller's own two cards in a hand that is over, by the hash of the hand",
		}),
		requireUser,
		validate("query", hashQuery),
		async (c) => {
			const { hash } = c.req.valid("query");
			const result = await verifyOwnHand(currentUser(c).id, hash);
			if (!result) {
				throw notOver();
			}
			keepPrivate(c);
			return c.json(result);
		}
	)
	.post(
		"/sit",
		describe({
			errors: [
				{ code: "BUY_IN", status: 400 },
				{ code: "INSUFFICIENT", status: 400 },
				{ code: "ALREADY_SEATED", status: 409 },
				{ code: "CHAIR_TAKEN", status: 409 },
				{ code: "IN_HAND", status: 409 },
				{ code: "SAME_CONNECTION", status: 409 },
			],
			response: pokerViewSchema,
			summary:
				"Take a chair and bring Lucky Coins to it; the next hand is dealt when two players are ready",
		}),
		requireUser,
		chairLimit,
		idempotent(),
		validate("json", pokerSitSchema),
		async (c) => {
			const input = c.req.valid("json");
			const { id } = currentUser(c);
			await sit(id, input);
			return c.json(await getTable(input.table, id));
		}
	)
	.post(
		"/top-up",
		describe({
			errors: [
				{ code: "BUY_IN", status: 400 },
				{ code: "INSUFFICIENT", status: 400 },
				{ code: "IN_HAND", status: 409 },
				{ code: "NOT_SEATED", status: 409 },
			],
			response: pokerViewSchema,
			summary: "Bring more Lucky Coins to the table, between two hands",
		}),
		requireUser,
		chairLimit,
		idempotent(),
		validate("json", pokerTopUpSchema),
		async (c) => {
			const input = c.req.valid("json");
			const { id } = currentUser(c);
			await topUp(id, input);
			return c.json(await getTable(input.table, id));
		}
	)
	.post(
		"/sit-out",
		describe({
			errors: [
				{ code: "BUY_IN", status: 400 },
				{ code: "NOT_SEATED", status: 409 },
			],
			response: pokerViewSchema,
			summary: "Sit out from the next hand on, or come back",
		}),
		requireUser,
		chairLimit,
		idempotent(),
		validate("json", pokerSitOutSchema),
		async (c) => {
			const input = c.req.valid("json");
			const { id } = currentUser(c);
			await sitOut(id, input);
			return c.json(await getTable(input.table, id));
		}
	)
	.post(
		"/moves",
		describe({
			errors: [
				{ code: "MOVE_NOT_ALLOWED", status: 400 },
				{ code: "TURN_OVER", status: 409 },
			],
			response: pokerViewSchema,
			summary: "Fold, check, call or raise on the caller's turn",
		}),
		requireUser,
		moveLimit,
		idempotent(),
		validate("json", pokerMoveSchema),
		async (c) => {
			const input = c.req.valid("json");
			const { id } = currentUser(c);
			await makeMove(id, input);
			return c.json(await getTable(input.table, id));
		}
	);
