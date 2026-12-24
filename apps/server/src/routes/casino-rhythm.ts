// Work package: casino. Hold the Beat (#210), mounted at /api/casino/rhythm
// before /api/casino, behind the 18+ gate of every /api/casino route. Behind
// the flag `rhythm`: while it is off every route here but the end of a round
// answers 404. The rules are in @hype/contracts/rhythm-rules, the money in
// ../services/casino/rhythm.ts and ../services/casino/rhythm-end.ts.
import {
	finishRhythmSchema,
	rhythmDetailSchema,
	rhythmFinishedSchema,
	rhythmHistorySchema,
	rhythmReviewsSchema,
	rhythmSongSchema,
	rhythmViewSchema,
	startRhythmSchema,
} from "@hype/contracts/rhythm";
import { cursorQuerySchema } from "@hype/db/lib/pagination";
import { Hono } from "hono";
import { z } from "zod";

import { requireFlag } from "../lib/flags";
import {
	type AppEnv,
	currentUser,
	rateLimit,
	requireRole,
	requireUser,
	validate,
} from "../lib/http";
import { idempotent } from "../lib/idempotency";
import { describe } from "../lib/route-meta";
import { startRhythm } from "../services/casino/rhythm";
import { endOverdueRhythm, finishRhythm } from "../services/casino/rhythm-end";
import { makeRhythmNotes } from "../services/casino/rhythm-notes";
import {
	getFinishedRhythm,
	getRhythm,
	getRhythmHistory,
	getRhythmReview,
	getRhythmRound,
} from "../services/casino/rhythm-views";

const objectId = z.string().regex(/^[a-f0-9]{24}$/iu, "Invalid id");
const idParam = z.object({ id: objectId });
const pageQuery = cursorQuerySchema.extend({
	limit: z.coerce.number().int().min(1).max(50).default(20),
});
const reviewQuery = pageQuery.extend({ player: objectId.optional() });

const practiceLimit = rateLimit({
	key: "casino.rhythm.practice",
	max: 30,
	windowMs: 60_000,
});
const startLimit = rateLimit({
	key: "casino.rhythm.start",
	max: 10,
	windowMs: 60_000,
});
const finishLimit = rateLimit({
	key: "casino.rhythm.finish",
	max: 20,
	windowMs: 60_000,
});

export const casinoRhythmRoutes = new Hono<AppEnv>()
	// Before the flag: a round that runs can still be finished when it goes off.
	.post(
		"/rounds/:id/presses",
		describe({
			errors: [
				{ code: "ROUND_NOT_FOUND", status: 404 },
				{ code: "ROUND_CLOSED", status: 409 },
				{ code: "TOO_EARLY", status: 409 },
				{ code: "TOO_LATE", status: 409 },
			],
			response: rhythmFinishedSchema,
			summary:
				"End a round with every key press of it, once; the server works out the score and pays",
		}),
		requireUser,
		finishLimit,
		idempotent(),
		validate("param", idParam),
		validate("json", finishRhythmSchema),
		async (c) => {
			const { id } = currentUser(c);
			const round = c.req.valid("param").id;
			await finishRhythm(id, round, c.req.valid("json"));
			return c.json(await getFinishedRhythm(id, round));
		}
	)
	.use("*", requireFlag("rhythm"))
	.get(
		"/",
		describe({
			response: rhythmViewSchema,
			summary:
				"Hold the Beat: the caller's round that runs, and the rounds that can still pay a profit today",
		}),
		async (c) => c.json(await getRhythm(c.get("user")?.id ?? null))
	)
	.get(
		"/practice",
		describe({
			response: rhythmSongSchema,
			summary:
				"New notes for a free practice round; nothing is kept and nothing is paid",
		}),
		requireUser,
		practiceLimit,
		(c) => c.json(makeRhythmNotes())
	)
	.get(
		"/history",
		describe({
			response: rhythmHistorySchema,
			summary: "The caller's own rounds of Hold the Beat, newest first",
		}),
		requireUser,
		validate("query", pageQuery),
		async (c) => {
			const { cursor, limit } = c.req.valid("query");
			return c.json(await getRhythmHistory(currentUser(c).id, cursor, limit));
		}
	)
	.get(
		"/rounds/:id",
		describe({
			errors: [{ code: "ROUND_NOT_FOUND", status: 404 }],
			response: rhythmDetailSchema,
			summary: "One of the caller's own rounds with its hit list",
		}),
		requireUser,
		validate("param", idParam),
		async (c) =>
			c.json(await getRhythmRound(currentUser(c).id, c.req.valid("param").id))
	)
	.get(
		"/review",
		describe({
			response: rhythmReviewsSchema,
			summary:
				"For staff: rounds with timing no person can hold, or all rounds of one player",
		}),
		requireRole("mod"),
		validate("query", reviewQuery),
		async (c) => {
			const { cursor, limit, player } = c.req.valid("query");
			return c.json(await getRhythmReview(player, cursor, limit));
		}
	)
	.get(
		"/review/:id",
		describe({
			errors: [{ code: "ROUND_NOT_FOUND", status: 404 }],
			response: rhythmDetailSchema,
			summary: "For staff: any player's round with its hit list",
		}),
		requireRole("mod"),
		validate("param", idParam),
		async (c) => c.json(await getRhythmRound(null, c.req.valid("param").id))
	)
	.post(
		"/rounds",
		describe({
			errors: [
				{ code: "INSUFFICIENT", status: 400 },
				{ code: "ROUND_OPEN", status: 409 },
			],
			response: rhythmViewSchema,
			summary:
				"Put in Lucky Coins and start a round of Hold the Beat; the server's clock starts",
		}),
		requireUser,
		startLimit,
		idempotent(),
		validate("json", startRhythmSchema),
		async (c) => {
			const { id } = currentUser(c);
			await endOverdueRhythm(id);
			await startRhythm(id, c.req.valid("json"));
			return c.json(await getRhythm(id));
		}
	);
