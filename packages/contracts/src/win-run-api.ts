// What /api/win-run answers (titantf/titan#213). Apart from ./win-run, which
// client bundles import without the schemas.
import { z } from "zod";

import { WIN_RUN_ENDS, WIN_RUN_GAMES } from "./win-run";

const winRunPrizeSchema = z.object({
	chest: z.literal("Rare").nullable(),
	gems: z.number().int(),
	xp: z.number().int(),
});

export const winRunSchema = z.object({
	/** Why it is over; null while it runs. */
	end: z.enum(WIN_RUN_ENDS).nullable(),
	endedAt: z.string().nullable(),
	/** The games that counted, oldest first. */
	games: z.array(
		z.object({
			at: z.string(),
			kind: z.enum(WIN_RUN_GAMES),
			map: z.string(),
			won: z.boolean(),
		})
	),
	id: z.string(),
	losses: z.number().int(),
	/** What it paid; null while it runs, and without a win. */
	paid: winRunPrizeSchema.nullable(),
	startedAt: z.string(),
	wins: z.number().int(),
});
export type WinRunView = z.infer<typeof winRunSchema>;

/** GET /api/win-run and POST /api/win-run */
export const winRunSummarySchema = z.object({
	/** The last runs that are over, newest first. */
	last: z.array(winRunSchema),
	/** The run the player is in. */
	run: winRunSchema.nullable(),
	/** Runs of this UTC week. */
	week: z.object({
		left: z.number().int(),
		resetsAt: z.string(),
	}),
});
export type WinRunSummary = z.infer<typeof winRunSummarySchema>;

/** POST /api/win-run/:id/end */
export const winRunEndedSchema = z.object({
	ended: winRunSchema,
	summary: winRunSummarySchema,
});
export type WinRunEnded = z.infer<typeof winRunEndedSchema>;
