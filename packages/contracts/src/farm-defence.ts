/**
 * Farm defence: request and response schemas of `/api/farm/defence`. The
 * crops, robots, goals and limits are zod free in ./farm-defence-rules, the
 * fight itself in ./farm-defence-engine.
 */
import { z } from "zod";

import { arcadePlayField } from "./arcade-play";
import { farmCropIdSchema } from "./farm";
import {
	DEFENCE,
	DEFENCE_CROP_IDS,
	DEFENCE_LIMITS,
} from "./farm-defence-rules";
import type { PlayerRef } from "./stats";

export const defenceModeSchema = z.enum(["daily", "free"]);
export type DefenceMode = z.infer<typeof defenceModeSchema>;

/** `POST /api/farm/defence/runs`: a daily run names its challenge. */
export const defenceStartSchema = z.discriminatedUnion("mode", [
	z.object({ day: z.number().int().positive(), mode: z.literal("daily") }),
	z.object({ mode: z.literal("free") }),
]);
export type DefenceStartInput = z.infer<typeof defenceStartSchema>;

export const defenceRunSchema = z.object({
	/** The daily challenge's number, null on a free run. */
	day: z.number().int().positive().nullable(),
	id: z.string(),
	mode: defenceModeSchema,
	/** What the waves are drawn from. */
	seed: z.number().int().nonnegative(),
	startedAt: z.string(),
});
export type DefenceRunView = z.infer<typeof defenceRunSchema>;

const tick = z.number().int().min(0).max(DEFENCE_LIMITS.maxTicks);
const lane = z
	.number()
	.int()
	.min(0)
	.max(DEFENCE.lanes - 1);
const tile = z
	.number()
	.int()
	.min(0)
	.max(DEFENCE.tiles - 1);

export const defenceOrderSchema = z.discriminatedUnion("act", [
	z.object({
		act: z.literal("plant"),
		crop: z.enum(DEFENCE_CROP_IDS),
		lane,
		tick,
		tile,
	}),
	z.object({ act: z.literal("dig"), lane, tick, tile }),
	z.object({ act: z.literal("ready"), tick }),
]);

/**
 * `POST /api/farm/defence/runs/:id/finish`: what the player did and how long
 * the fight ran, never the result.
 */
export const defenceFinishSchema = z.object({
	orders: z.array(defenceOrderSchema).max(DEFENCE_LIMITS.maxOrders),
	ticks: tick,
});
export type DefenceFinishInput = z.infer<typeof defenceFinishSchema>;

const bestSchema = z.object({
	destroyed: z.number().int().nonnegative(),
	waves: z.number().int().nonnegative(),
});
export type DefenceBest = z.infer<typeof bestSchema>;

export const defenceFinishResultSchema = z.object({
	/** The player's best of all time after this run. */
	allTime: bestSchema.nullable(),
	/** The player's best of this daily challenge after this run (null on a free
	 * run). */
	daily: bestSchema.nullable(),
	destroyed: z.number().int().nonnegative(),
	/** What the goals of the daily challenge this run reached first paid. */
	goals: z.object({
		/** Credits (cents) the weekly limit held back. */
		cappedCents: z.number().int().nonnegative(),
		creditsCents: z.number().int().nonnegative(),
		/** Goals this run was the first to reach. */
		reached: z.number().int().nonnegative(),
		seeds: z.array(farmCropIdSchema),
	}),
	/** True when this run raised a saved best. */
	newBest: z.boolean(),
	/** XP for the waves held; null when nothing was paid. */
	play: arcadePlayField,
	/** Waves held. */
	waves: z.number().int().nonnegative(),
});
export type DefenceFinishResult = z.infer<typeof defenceFinishResultSchema>;

/** Error codes of `/api/farm/defence` a client may switch on. */
export const DEFENCE_ERRORS = {
	dayClosed: "DEFENCE_DAY_CLOSED",
	expired: "DEFENCE_RUN_EXPIRED",
	finished: "DEFENCE_RUN_FINISHED",
	notFound: "DEFENCE_RUN_NOT_FOUND",
	notYours: "DEFENCE_RUN_NOT_YOURS",
	rejected: "DEFENCE_REPLAY_REJECTED",
} as const;

/* ------------------------------- leaderboard ------------------------------ */

export const DEFENCE_BOARD_SIZE = 25;

export interface DefenceBoardRow extends DefenceBest {
	player: PlayerRef;
	rank: number;
}

export interface DefenceBoard {
	/** The signed-in player's own row, null when signed out or without a run. */
	me: DefenceBoardRow | null;
	rows: DefenceBoardRow[];
}

/** `GET /api/farm/defence/leaderboard`. */
export interface DefenceLeaderboard {
	allTime: DefenceBoard;
	/** The number of today's challenge (UTC). */
	day: number;
	today: DefenceBoard;
}

const boardRowSchema = z.object({
	destroyed: z.number(),
	player: z.object({
		avatar: z.string(),
		name: z.string(),
		nameColor: z.string(),
		steamId: z.string(),
	}),
	rank: z.number(),
	waves: z.number(),
});

const boardSchema = z.object({
	me: boardRowSchema.nullable(),
	rows: z.array(boardRowSchema),
});

/** Response doc of `GET /api/farm/defence/leaderboard` (the OpenAPI export). */
export const defenceLeaderboardSchema = z.object({
	allTime: boardSchema,
	day: z.number(),
	today: boardSchema,
});
