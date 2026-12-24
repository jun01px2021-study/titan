/**
 * The Old Pond: request and response schemas of `/api/fishing`. The things in
 * the pond, the rules and the fight are zod free in ./fishing-catches,
 * ./fishing-rules and ./fishing-reel (client bundles import them from there).
 * Weights are whole grams, prices whole cents.
 */
import { z } from "zod";

import { arcadePlayField } from "./arcade-play";
import { arcadeWeekSchema } from "./farm";
import { FISHING_CATCH_IDS } from "./fishing-catches";
import { REEL_TOGGLES_MAX } from "./fishing-reel";
import { FISHING_RULES } from "./fishing-rules";

const count = z.number().int().min(0);
const lineId = z.string().regex(/^[\da-f]{24}$/);

export const fishingCatchIdSchema = z.enum(FISHING_CATCH_IDS);

export const fishingCastSchema = z.object({
	/** More time to strike and a line that pulls softer. */
	calm: z.boolean().default(false),
	/** Cut the line that is still out (another tab, a page that was closed). */
	cut: z.boolean().default(false),
});
export const fishingLineSchema = z.object({ line: lineId });
export const fishingReelSchema = z.object({
	line: lineId,
	/** Ticks (50 ms) the button changed on: down, up, down and so on. */
	toggles: z.array(z.number().int().min(1).max(100_000)).max(REEL_TOGGLES_MAX),
});
/** Which catches of the basket; none named means all of them. */
export const fishingBasketSchema = z.object({
	ids: z.array(lineId).min(1).max(FISHING_RULES.basket).optional(),
});

export const fishingItemSchema = z.object({
	catchId: fishingCatchIdSchema,
	/** What it sells for. */
	cents: count,
	grams: count,
	id: z.string(),
});
export type FishingItem = z.infer<typeof fishingItemSchema>;

export const fishingRecordSchema = z.object({
	/** Heaviest one landed, in grams. */
	best: count,
	catchId: fishingCatchIdSchema,
	/** How many were landed. */
	count,
	firstAt: z.string(),
});
export type FishingRecord = z.infer<typeof fishingRecordSchema>;

export const fishingStateSchema = z.object({
	basket: z.array(fishingItemSchema),
	/** Everything landed at least once. */
	book: z.array(fishingRecordSchema),
	/** The line in the water, if any. It never says what is coming, or when. */
	line: z
		.object({
			calm: z.boolean(),
			id: z.string(),
			stage: z.enum(["hooked", "waiting"]),
		})
		.nullable(),
	now: z.string(),
	/** The weekly credit cap the arcade games share. */
	week: arcadeWeekSchema,
});
export type FishingState = z.infer<typeof fishingStateSchema>;

export const fishingCastResultSchema = z.object({
	calm: z.boolean(),
	line: z.string(),
});
export type FishingCastResult = z.infer<typeof fishingCastResultSchema>;

export const fishingBiteResultSchema = z.object({
	/** True: the float is under. False: not yet, ask again. */
	bite: z.boolean(),
});
export type FishingBiteResult = z.infer<typeof fishingBiteResultSchema>;

export const fishingStrikeResultSchema = z.object({
	/** The fight, only when it hooked. */
	reel: z
		.object({
			calm: z.boolean(),
			pull: z.number().int().min(1).max(5),
			seed: count,
		})
		.nullable(),
	result: z.enum(["early", "hooked", "late"]),
});
export type FishingStrikeResult = z.infer<typeof fishingStrikeResultSchema>;

export const fishingReelResultSchema = z.object({
	/** Heavier than every one of its kind the player landed before. */
	best: z.boolean(),
	/** True when this one was the last page of the book: the title is theirs. */
	bookFull: z.boolean(),
	end: z.enum(["landed", "slipped", "snapped", "tired"]),
	/** First one of its kind. */
	first: z.boolean(),
	/** What came up, only when it was landed. */
	item: fishingItemSchema.nullable(),
	play: arcadePlayField,
	state: fishingStateSchema,
});
export type FishingReelResult = z.infer<typeof fishingReelResultSchema>;

export const fishingSellResultSchema = z.object({
	/** Catches sold; fewer than asked for when the weekly cap allows no more. */
	count,
	creditsCents: count,
	play: arcadePlayField,
	state: fishingStateSchema,
});
export type FishingSellResult = z.infer<typeof fishingSellResultSchema>;

export const fishingReleaseResultSchema = z.object({
	count,
	state: fishingStateSchema,
});
export type FishingReleaseResult = z.infer<typeof fishingReleaseResultSchema>;

const boardRowSchema = z.object({
	catchId: fishingCatchIdSchema,
	grams: count,
	player: z.object({
		avatar: z.string(),
		name: z.string(),
		nameColor: z.string(),
		steamId: z.string(),
	}),
	rank: z.number().int(),
});
export type FishingBoardRow = z.infer<typeof boardRowSchema>;

export const fishingBoardSchema = z.object({
	/** The player's own row, null without a catch this week. */
	me: boardRowSchema.nullable(),
	resetsAt: z.string(),
	rows: z.array(boardRowSchema),
});
export type FishingBoard = z.infer<typeof fishingBoardSchema>;
