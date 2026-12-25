// Daily Games (`/arcade/daily`, #1812). Mounted at /api/arcade/daily by
// ./index.ts, behind the 18+ check of the arcade (`arcadeGate`: reads are
// open). The browser sends only choices; every board, result and amount is the
// server's (services/daily-games).
//
//   GET  /                          anyone  the player's coins, card and games
//   POST /claim                     user    today's coin, and the bonus it brings
//   POST /plays { game }            user    spend a coin and deal a game
//   POST /plays/:id/moves { … }     user    one choice; the last one pays
//
// A coin cannot be bought, staked or traded: there is no route for it.
import {
	dailyGamesClaimSchema,
	dailyGamesMoveSchema,
	dailyGamesPlayResponseSchema,
	dailyGamesResponseSchema,
	dailyGamesStartSchema,
} from "@hype/contracts/daily-games/schemas";
import { ProfileModel } from "@hype/db";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppContext,
	type AppEnv,
	objectId,
	rateLimit,
	requireUser,
	validate,
} from "../lib/http";
import { idempotent } from "../lib/idempotency";
import { describe } from "../lib/route-meta";
import type { DailyPlayer } from "../services/daily-games/account";
import { claimDailyCoin } from "../services/daily-games/claim";
import {
	DailyGamesError,
	dailyGamesErrorDocs,
} from "../services/daily-games/errors";
import { moveDailyPlay, startDailyPlay } from "../services/daily-games/plays";
import { dailyGamesPage } from "../services/daily-games/state";

const TAGS = ["daily-games"];

/** One bucket for everything a player does (a full day is under 30 requests). */
const playLimit = rateLimit({
	key: "daily-games.play",
	max: 60,
	windowMs: 60_000,
});

const EVERY_PLAY = ["BANNED", "DAILY_GAMES_BUSY", "PROFILE_NOT_FOUND"] as const;

/** The signed-in player, or null. The profile gives the SteamID64. */
async function viewerOf(c: AppContext): Promise<DailyPlayer | null> {
	const user = c.get("user");
	if (!user) {
		return null;
	}
	const profile =
		c.get("profile") ??
		(await ProfileModel.findOne({ userId: user.id }, { steamId: 1 }).lean<{
			steamId?: string;
		}>());
	return profile?.steamId
		? { steamId: profile.steamId, userId: String(user.id) }
		: null;
}

async function playerOf(c: AppContext): Promise<DailyPlayer> {
	const player = await viewerOf(c);
	if (!player) {
		throw new DailyGamesError("PROFILE_NOT_FOUND");
	}
	return player;
}

export const dailyGamesRoutes = new Hono<AppEnv>()
	.get(
		"/",
		describe({
			response: dailyGamesResponseSchema,
			summary:
				"Your daily coins, week card, today's games and any open play (state is null when signed out)",
			tags: TAGS,
		}),
		async (c) => c.json(await dailyGamesPage(await viewerOf(c)))
	)
	.post(
		"/claim",
		describe({
			errors: dailyGamesErrorDocs(
				"ALREADY_CLAIMED",
				"POCKET_FULL",
				...EVERY_PLAY
			),
			response: dailyGamesClaimSchema,
			summary:
				"Claim today's coin, once per UTC day; the 7th stamp pays the weekly bonus",
			tags: TAGS,
		}),
		requireUser,
		playLimit,
		idempotent(),
		async (c) => c.json(await claimDailyCoin(await playerOf(c)))
	)
	.post(
		"/plays",
		describe({
			errors: dailyGamesErrorDocs(
				"PLAY_OPEN",
				"PLAYED_TODAY",
				"NO_DAILY_COIN",
				...EVERY_PLAY
			),
			response: dailyGamesPlayResponseSchema,
			summary: "Spend one daily coin on a game; each game once per UTC day",
			tags: TAGS,
		}),
		requireUser,
		playLimit,
		idempotent(),
		validate("json", dailyGamesStartSchema),
		async (c) =>
			c.json(await startDailyPlay(await playerOf(c), c.req.valid("json").game))
	)
	.post(
		"/plays/:id/moves",
		describe({
			errors: dailyGamesErrorDocs(
				"PLAY_NOT_FOUND",
				"PLAY_OVER",
				"MOVE_NOT_ALLOWED",
				...EVERY_PLAY
			),
			response: dailyGamesPlayResponseSchema,
			summary: "Make one choice in your open play; the last one pays it out",
			tags: TAGS,
		}),
		requireUser,
		playLimit,
		idempotent(),
		validate("param", z.object({ id: objectId })),
		validate("json", dailyGamesMoveSchema),
		async (c) =>
			c.json(
				await moveDailyPlay(
					await playerOf(c),
					c.req.valid("param").id,
					c.req.valid("json")
				)
			)
	);
