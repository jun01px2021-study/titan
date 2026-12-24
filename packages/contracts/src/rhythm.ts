/**
 * Hold the Beat (#210) wire contracts (`/api/casino/rhythm/*`). The page sends
 * the stake, and at the end every key press; the notes, the clock, the score
 * and the payout come from the server. The rules are in ./rhythm-rules.
 */
import { z } from "zod";

import {
	RHYTHM_LANES,
	RHYTHM_MAX_COINS,
	RHYTHM_MAX_PRESSES,
	RHYTHM_MIN_COINS,
	RHYTHM_ROUND_MS,
} from "./rhythm-rules";

/* -------------------------------- requests -------------------------------- */

export const startRhythmSchema = z.strictObject({
	coins: z.number().int().min(RHYTHM_MIN_COINS).max(RHYTHM_MAX_COINS),
});
export type StartRhythmInput = z.infer<typeof startRhythmSchema>;

export const finishRhythmSchema = z.strictObject({
	/** Every key press, in milliseconds since the round was opened. */
	presses: z
		.array(
			z.strictObject({
				at: z.number().int().min(0).max(RHYTHM_ROUND_MS),
				lane: z
					.number()
					.int()
					.min(0)
					.max(RHYTHM_LANES - 1),
			})
		)
		.max(RHYTHM_MAX_PRESSES),
});
export type FinishRhythmInput = z.infer<typeof finishRhythmSchema>;

/* -------------------------------- responses ------------------------------- */

const noteSchema = z.object({ at: z.number(), lane: z.number() });

export const rhythmSongSchema = z.object({
	/** Beats per minute. */
	bpm: z.number(),
	notes: z.array(noteSchema),
});
export type RhythmSong = z.infer<typeof rhythmSongSchema>;

/** A round that runs. */
export const rhythmOpenSchema = rhythmSongSchema.extend({
	coins: z.number(),
	/** Milliseconds since the server opened the round. */
	elapsed: z.number(),
	id: z.string(),
});
export type RhythmOpen = z.infer<typeof rhythmOpenSchema>;

/** A round that is over. */
export const rhythmPlayedSchema = z.object({
	bpm: z.number(),
	/** The ten paying rounds of the day were used up, so there was no profit. */
	capped: z.boolean(),
	coins: z.number(),
	endedAt: z.string(),
	extra: z.number(),
	good: z.number(),
	id: z.string(),
	missed: z.number(),
	/** `timeout`: no result arrived; `returned`: ended without a result. */
	outcome: z.enum(["played", "timeout", "returned"]),
	payout: z.number(),
	perfect: z.number(),
	/** In thousandths: 970 is 97 %. */
	score: z.number(),
	/** Timing no person can hold: the stake back at most. */
	tooExact: z.boolean(),
});
export type RhythmPlayed = z.infer<typeof rhythmPlayedSchema>;

export const rhythmViewSchema = z.object({
	/** The viewer's round that runs. */
	open: rhythmOpenSchema.nullable(),
	/** Rounds that can still pay a profit today. */
	paying: z.number(),
});
export type RhythmView = z.infer<typeof rhythmViewSchema>;

export const rhythmFinishedSchema = z.object({
	paying: z.number(),
	round: rhythmPlayedSchema,
});
export type RhythmFinished = z.infer<typeof rhythmFinishedSchema>;

/** One round with its hit list: how far off the hit of each note was. */
export const rhythmDetailSchema = z.object({
	hits: z.array(
		noteSchema.extend({
			/** Milliseconds late, early below 0; null when it was missed. */
			offset: z.number().nullable(),
		})
	),
	/** Presses that hit no note. */
	loose: z.array(noteSchema),
	round: rhythmPlayedSchema,
	/** Most hits lie within so many ms of the usual offset; null for few hits. */
	spread: z.number().nullable(),
});
export type RhythmDetail = z.infer<typeof rhythmDetailSchema>;

/** A row of the staff list. */
export const rhythmReviewSchema = z.object({
	player: z.object({
		avatar: z.string(),
		id: z.string(),
		name: z.string(),
		nameColor: z.string(),
		steamId: z.string(),
	}),
	round: rhythmPlayedSchema,
	spread: z.number().nullable(),
});
export type RhythmReview = z.infer<typeof rhythmReviewSchema>;

const pageOf = <T extends z.ZodType>(item: T) =>
	z.object({ items: z.array(item), nextCursor: z.string().nullable() });

export const rhythmHistorySchema = pageOf(rhythmPlayedSchema);
export const rhythmReviewsSchema = pageOf(rhythmReviewSchema);
