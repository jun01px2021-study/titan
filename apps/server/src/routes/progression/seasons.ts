// Work package: progression, seasons (1-month UTC calendar seasons, season XP,
// season leaderboards, past seasons' frozen standings, season badges).
// Mounted at /api/progression/seasons. Every read is public except /me and
// /:number/around; the card of a private profile (/players/:steamId) is only
// for its owner and staff, like the profile itself.
import type {
	MySeasonResponse,
	PlayerSeasonsResponse,
	SeasonAroundResponse,
	SeasonCountriesResponse,
	SeasonLeaderboardResponse,
	SeasonsResponse,
} from "@hype/contracts/progression";
import {
	SEASON_BOARD_STATS,
	SEASON_STAT_KEYS,
} from "@hype/contracts/progression-season-stats";
import type { SeasonGoalResponse } from "@hype/contracts/season-goal";
import { type Context, Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	cacheFor,
	currentUser,
	HttpError,
	requireUser,
	validate,
} from "../../lib/http";
import { describe } from "../../lib/route-meta";
import { seasonGoalView } from "../../services/progression/seasons/goal-view";
import {
	seasonAround,
	seasonCountries,
	seasonLeaderboard,
	seasonsOverview,
} from "../../services/progression/seasons/leaderboard";
import { toSeasonDto } from "../../services/progression/seasons/seasons";
import {
	mySeason,
	playerSeasonsFor,
} from "../../services/progression/seasons/standing";
import { viewerOf } from "../social/context";

const TAGS = ["progression"];

/** Browser/CDN cache of public season reads: 60 s fresh, 5 min stale-while-revalidate. */
const publicCache = (c: Context<AppEnv>) =>
	cacheFor(c, 60, { staleWhileRevalidate: 300 });

const seasonNotFound = () =>
	new HttpError(404, "SEASON_NOT_FOUND", "No such season");

const SEASON_NUMBER = z.coerce.number().int().min(1).max(100_000);
const numberParam = z.object({ number: SEASON_NUMBER });
const countryQuery = z.object({
	/** ISO2 code (the code the country leaderboard uses). */
	country: z
		.string()
		.regex(/^[A-Za-z]{2}$/u, "ISO 3166 alpha-2 code")
		.transform((v) => v.toUpperCase())
		.optional(),
});
/** A season board: the country, and what it ranks by (default: season XP). */
const boardQuery = countryQuery.extend({
	stat: z.enum(SEASON_BOARD_STATS).optional(),
});

/* ------------------------- response schemas (docs) ------------------------ */

const seasonSchema = z.object({
	endsAt: z.string(),
	frozenAt: z.string().nullable(),
	name: z.string(),
	number: z.number().int(),
	players: z.number().int(),
	rewardsPaidAt: z.string().nullable(),
	startsAt: z.string(),
	status: z.enum(["active", "frozen"]),
});
const countrySchema = z.object({ code: z.string(), name: z.string() });
const standingSchema = z.object({
	country: countrySchema.nullable(),
	countryRank: z.number().int().nullable(),
	frozen: z.boolean(),
	level: z.number().int(),
	progress: z.number(),
	rank: z.number().int(),
	season: z.number().int(),
	xp: z.number().int(),
	xpForNextLevel: z.number().int(),
	xpIntoLevel: z.number().int(),
});
const badgeSchema = z.object({
	awardedAt: z.string(),
	kind: z.string(),
	label: z.string(),
	season: z.number().int(),
});
const seasonsResponseSchema = z.object({
	current: seasonSchema.nullable(),
	items: z.array(seasonSchema),
});
/** Every season stat (0 for the ones the player has none of yet). */
const seasonStatsSchema = z.object(
	Object.fromEntries(SEASON_STAT_KEYS.map((key) => [key, z.number()]))
);
const leaderboardRowSchema = z.object({
	country: countrySchema.nullable(),
	level: z.number().int(),
	player: z.object({
		avatar: z.string(),
		name: z.string(),
		nameColor: z.string(),
		steamId: z.string(),
	}),
	rank: z.number().int(),
	stats: seasonStatsSchema,
	/** What the board ranks by: the season XP, or the picked stat as stored. */
	value: z.number(),
	xp: z.number().int(),
});
const leaderboardResponseSchema = z.object({
	country: countrySchema.nullable(),
	frozen: z.boolean(),
	items: z.array(leaderboardRowSchema),
	season: seasonSchema,
	stat: z.enum(SEASON_BOARD_STATS),
});
const aroundResponseSchema = z.object({
	items: z.array(leaderboardRowSchema),
});
const countriesResponseSchema = z.object({
	items: z.array(countrySchema.extend({ players: z.number().int() })),
});
const myResponseSchema = z.object({
	season: seasonSchema.nullable(),
	standing: standingSchema.nullable(),
});
const chestsSchema = z.object({ count: z.number().int(), tier: z.string() });
const rankSchema = z.object({
	rank: z.number().int(),
	reward: z.object({
		chests: chestsSchema,
		creditsCents: z.number().int(),
		gems: z.number().int(),
		paidAt: z.string(),
		xp: z.number().int(),
	}),
	season: z.object({
		endsAt: z.string(),
		name: z.string(),
		number: z.number().int(),
		players: z.number().int(),
		startsAt: z.string(),
	}),
});
const playerResponseSchema = z.object({
	badges: z.array(badgeSchema),
	current: z
		.object({ season: seasonSchema, standing: standingSchema.nullable() })
		.nullable(),
	history: z.array(standingSchema),
	ranks: z.array(rankSchema),
});

const goalResponseSchema = z.object({
	goal: z
		.object({
			boostActiveUntil: z.string().nullable(),
			milestones: z.array(
				z.object({
					kind: z.string(),
					paidToYou: z.boolean(),
					percent: z.number(),
					reached: z.boolean(),
					reward: z.string(),
				})
			),
			percent: z.number(),
			season: z.object({
				endsAt: z.string(),
				name: z.string(),
				number: z.number().int(),
				startsAt: z.string(),
			}),
			top: z.array(
				z.object({
					amount: z.number(),
					avatarUrl: z.string().nullable(),
					href: z.string().optional(),
					name: z.string(),
					rank: z.number().int(),
				})
			),
			tracks: z.array(
				z.object({
					current: z.number(),
					goal: z.number(),
					id: z.string(),
					label: z.string(),
					unit: z.string(),
				})
			),
			you: z
				.object({
					contributed: z.boolean(),
					hours: z.number(),
					qualifies: z.boolean(),
				})
				.nullable(),
		})
		.nullable(),
});

export const seasonsRoutes = new Hono<AppEnv>()
	.get(
		"/",
		describe({
			response: seasonsResponseSchema,
			summary: "Seasons, newest first, and the current one",
			tags: TAGS,
		}),
		async (c) => {
			const body: SeasonsResponse = await seasonsOverview();
			publicCache(c);
			return c.json(body);
		}
	)
	.get(
		"/goal",
		describe({
			response: goalResponseSchema,
			summary:
				"The running season's community goal: tracks, milestones, top players and, signed in, your part (null while the season has no goal yet)",
			tags: TAGS,
		}),
		async (c) => {
			// Depends on the viewer: keeps the API's default `private, no-store`.
			const body: SeasonGoalResponse = {
				goal: await seasonGoalView(c.get("user")?.id ?? null),
			};
			return c.json(body);
		}
	)
	.get(
		"/me",
		describe({
			errors: [{ code: "SEASON_NOT_FOUND", status: 404 }],
			response: myResponseSchema,
			summary: "My season XP, level and rank (also outside the top 100)",
			tags: TAGS,
		}),
		requireUser,
		validate("query", z.object({ season: SEASON_NUMBER.optional() })),
		async (c) => {
			const { season: number } = c.req.valid("query");
			const { season, standing } = await mySeason(currentUser(c).id, number);
			if (number !== undefined && !season) {
				throw seasonNotFound();
			}
			const body: MySeasonResponse = {
				season: season ? toSeasonDto(season) : null,
				standing,
			};
			return c.json(body);
		}
	)
	.get(
		"/players/:steamId",
		describe({
			response: playerResponseSchema,
			summary:
				"A player's current season level, past standings and badges (empty for a private profile, except for its owner and staff)",
			tags: TAGS,
		}),
		validate(
			"param",
			z.object({ steamId: z.string().regex(/^\d{17}$/u, "SteamID64") })
		),
		async (c) => {
			const res = await playerSeasonsFor(
				c.req.valid("param").steamId,
				viewerOf(c)
			);
			// A private profile's answer depends on the viewer: it keeps the API's
			// default `private, no-store`.
			if (res.shared) {
				publicCache(c);
			}
			const body: PlayerSeasonsResponse = res.body;
			return c.json(body);
		}
	)
	.get(
		"/:number/leaderboard",
		describe({
			errors: [{ code: "SEASON_NOT_FOUND", status: 404 }],
			response: leaderboardResponseSchema,
			summary:
				"Top 100 of a season by season XP (live, or the frozen final standings) or by one season stat (`stat`), globally or in one country",
			tags: TAGS,
		}),
		validate("param", numberParam),
		validate("query", boardQuery),
		async (c) => {
			const { number } = c.req.valid("param");
			const { country, stat } = c.req.valid("query");
			const body: SeasonLeaderboardResponse | null = await seasonLeaderboard(
				number,
				country ?? null,
				stat
			);
			if (!body) {
				throw seasonNotFound();
			}
			publicCache(c);
			return c.json(body);
		}
	)
	.get(
		"/:number/around",
		describe({
			errors: [{ code: "SEASON_NOT_FOUND", status: 404 }],
			response: aroundResponseSchema,
			summary:
				"Me and the players ranked around me on a season board: up to 5 above, me, then below, 10 rows in all (empty when I am not on that board)",
			tags: TAGS,
		}),
		requireUser,
		validate("param", numberParam),
		validate("query", boardQuery),
		async (c) => {
			const { number } = c.req.valid("param");
			const { country, stat } = c.req.valid("query");
			// Depends on the viewer: keeps the API's default `private, no-store`.
			const body: SeasonAroundResponse | null = await seasonAround(
				number,
				currentUser(c).id,
				country ?? null,
				stat
			);
			if (!body) {
				throw seasonNotFound();
			}
			return c.json(body);
		}
	)
	.get(
		"/:number/countries",
		describe({
			errors: [{ code: "SEASON_NOT_FOUND", status: 404 }],
			response: countriesResponseSchema,
			summary: "Countries with players in a season, most players first",
			tags: TAGS,
		}),
		validate("param", numberParam),
		async (c) => {
			const body: SeasonCountriesResponse | null = await seasonCountries(
				c.req.valid("param").number
			);
			if (!body) {
				throw seasonNotFound();
			}
			publicCache(c);
			return c.json(body);
		}
	);
