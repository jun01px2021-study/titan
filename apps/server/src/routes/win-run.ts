// Win runs (#213). Mounted at /api/win-run by ./index.ts. All of it is the
// player's own; the games that count come from the game servers.
//
//   GET  /          user  the run, the last runs, and the runs left this week
//   POST /          user  start a run (Idempotency-Key)
//   POST /:id/end   user  end it and get what its wins are worth (Idempotency-Key)
import {
	winRunEndedSchema,
	winRunSummarySchema,
} from "@hype/contracts/win-run-api";
import { type Context, Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	currentProfile,
	objectId,
	rateLimit,
	requireUser,
	validate,
} from "../lib/http";
import { idempotent } from "../lib/idempotency";
import { describe } from "../lib/route-meta";
import {
	endWinRun,
	startWinRun,
	WIN_RUN_WRITE_LIMIT,
	type WinRunPlayer,
	winRunSummary,
} from "../services/game/win-run/runs";

const readLimit = rateLimit({
	key: "winRun.read",
	max: 60,
	store: "memory",
	windowMs: 60_000,
});

const writeLimit = rateLimit(WIN_RUN_WRITE_LIMIT);

const playerOf = (c: Context<AppEnv>): WinRunPlayer => {
	const { steamId, userId } = currentProfile(c);
	return { steamId, userId };
};

export const winRunRoutes = new Hono<AppEnv>()
	/** GET /api/win-run → { last, run, week }. */
	.get(
		"/",
		describe({
			response: winRunSummarySchema,
			summary: "Your win run, your last runs and the runs left this week",
			tags: ["win-run"],
		}),
		requireUser,
		readLimit,
		async (c) => c.json(await winRunSummary(playerOf(c)))
	)
	/** POST /api/win-run → { last, run, week }. */
	.post(
		"/",
		describe({
			errors: [
				{ code: "WIN_RUN_ACTIVE", status: 409 },
				{ code: "WIN_RUN_WEEK_DONE", status: 409 },
				{ code: "IDEMPOTENCY_KEY_REQUIRED", status: 400 },
			],
			response: winRunSummarySchema,
			summary: "Start a win run",
			tags: ["win-run"],
		}),
		requireUser,
		writeLimit,
		idempotent(),
		async (c) => c.json(await startWinRun(playerOf(c)))
	)
	/** POST /api/win-run/:id/end → { ended, summary }. */
	.post(
		"/:id/end",
		describe({
			errors: [
				{ code: "WIN_RUN_NOT_FOUND", status: 404 },
				{ code: "IDEMPOTENCY_KEY_REQUIRED", status: 400 },
			],
			response: winRunEndedSchema,
			summary: "End your win run and get its reward",
			tags: ["win-run"],
		}),
		requireUser,
		writeLimit,
		idempotent(),
		validate("param", z.object({ id: objectId })),
		async (c) => c.json(await endWinRun(playerOf(c), c.req.valid("param").id))
	);
