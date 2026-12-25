/**
 * Smissmas Sleigh Run: request and response schemas of `/api/sleigh`. The
 * calendar is zod free in ./sleigh-season, the numbers in ./sleigh-rules, the
 * flight itself in ./sleigh-engine.
 */
import { z } from "zod";

import { arcadePlayField } from "./arcade-play";
import { SLEIGH_LIMITS } from "./sleigh-rules";
import { FIRST_SLEIGH_YEAR } from "./sleigh-season";
import type { PlayerRef } from "./stats";

export const sleighModeSchema = z.enum(["daily", "free"]);
export type SleighMode = z.infer<typeof sleighModeSchema>;

/** `POST /api/sleigh/runs`: a run on today's route names its day. */
export const sleighStartSchema = z.discriminatedUnion("mode", [
	z.object({ day: z.number().int().positive(), mode: z.literal("daily") }),
	z.object({ mode: z.literal("free") }),
]);
export type SleighStartInput = z.infer<typeof sleighStartSchema>;

export const sleighRunSchema = z.object({
	/** The day whose route it is, null on a free run. */
	day: z.number().int().positive().nullable(),
	id: z.string(),
	mode: sleighModeSchema,
	/** What the route is drawn from. */
	seed: z.number().int().nonnegative(),
	startedAt: z.string(),
	/** The December the run counts for. */
	year: z.number().int(),
});
export type SleighRunView = z.infer<typeof sleighRunSchema>;

/**
 * `POST /api/sleigh/runs/:id/finish`: where the player steered and what they
 * dropped, never the score. Both lists are flat to keep them small: the
 * replay (./sleigh-replay) checks every number in them.
 */
export const sleighFinishSchema = z.object({
	/** `[tick, x, height, ...]`, x and height in centimetres. */
	steers: z.array(z.number().int()).max(SLEIGH_LIMITS.maxSteers * 3),
	/** `[tick, load, ...]`: 0 is a present, 1 is coal. */
	throws: z.array(z.number().int()).max(SLEIGH_LIMITS.maxThrows * 2),
	ticks: z.number().int().min(0).max(SLEIGH_LIMITS.maxTicks),
});
export type SleighFinishInput = z.infer<typeof sleighFinishSchema>;

const placeSchema = z.number().int().positive().nullable();

export const sleighFinishResultSchema = z.object({
	/** The most hits in a row. */
	combo: z.number().int().nonnegative(),
	/** The player's best score on today's route after this run (null on a free
	 * run). */
	dailyBest: z.number().int().nonnegative().nullable(),
	delivered: z.number().int().nonnegative(),
	/** True when the sleigh reached the tree. */
	finished: z.boolean(),
	/** True when this run raised a saved best. */
	newBest: z.boolean(),
	perfect: z.number().int().nonnegative(),
	/** The player's places after this run. */
	place: z.object({ season: placeSchema, today: placeSchema }),
	/** XP for the presents delivered; null when nothing was paid. */
	play: arcadePlayField,
	score: z.number().int().nonnegative(),
	/** The player's best score of this December after this run. */
	seasonBest: z.number().int().nonnegative().nullable(),
});
export type SleighFinishResult = z.infer<typeof sleighFinishResultSchema>;

/** Error codes of `/api/sleigh` a client may switch on. */
export const SLEIGH_ERRORS = {
	dayClosed: "SLEIGH_DAY_CLOSED",
	expired: "SLEIGH_RUN_EXPIRED",
	finished: "SLEIGH_RUN_FINISHED",
	notFound: "SLEIGH_RUN_NOT_FOUND",
	notYours: "SLEIGH_RUN_NOT_YOURS",
	rejected: "SLEIGH_REPLAY_REJECTED",
	seasonClosed: "SLEIGH_SEASON_CLOSED",
} as const;

/* ------------------------------- leaderboard ------------------------------ */

export const SLEIGH_BOARD_SIZE = 25;

/** `GET /api/sleigh/leaderboard?year=`: this season's, or an earlier one. */
export const sleighBoardQuerySchema = z.object({
	year: z.coerce.number().int().min(FIRST_SLEIGH_YEAR).max(9999).optional(),
});

export interface SleighBoardRow {
	delivered: number;
	player: PlayerRef;
	rank: number;
	score: number;
}

export interface SleighBoard {
	/** The signed-in player's own row, null when signed out or without a run. */
	me: SleighBoardRow | null;
	rows: SleighBoardRow[];
}

export interface SleighChampion {
	player: PlayerRef;
	score: number;
	year: number;
}

export interface SleighLeaderboard {
	/** The winner of every finished December, the newest first. */
	champions: SleighChampion[];
	/** When this season closes; past while the game is closed. */
	closesAt: string;
	/** The number of today's route. */
	day: number;
	open: boolean;
	/** When the game opens (again). */
	opensAt: string;
	season: SleighBoard;
	/** Today's route; null out of season and on an earlier year. */
	today: SleighBoard | null;
	/** The December `season` is from. */
	year: number;
	/** Every December with a leaderboard, the newest first. */
	years: number[];
}

const playerSchema = z.object({
	avatar: z.string(),
	name: z.string(),
	nameColor: z.string(),
	steamId: z.string(),
});

const boardRowSchema = z.object({
	delivered: z.number(),
	player: playerSchema,
	rank: z.number(),
	score: z.number(),
});

const boardSchema = z.object({
	me: boardRowSchema.nullable(),
	rows: z.array(boardRowSchema),
});

/** Response doc of `GET /api/sleigh/leaderboard` (the OpenAPI export). */
export const sleighLeaderboardSchema = z.object({
	champions: z.array(
		z.object({ player: playerSchema, score: z.number(), year: z.number() })
	),
	closesAt: z.string(),
	day: z.number(),
	open: z.boolean(),
	opensAt: z.string(),
	season: boardSchema,
	today: boardSchema.nullable(),
	year: z.number(),
	years: z.array(z.number()),
});
