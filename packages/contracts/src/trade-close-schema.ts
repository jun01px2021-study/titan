// Request and response shapes for #1373: the close answer and the admin
// counts. Constants live in `./trade-close` (no zod).

import { z } from "zod";

import { plainTextSchema } from "./tf2-shared/plain-text";
import {
	CLOSE_STATS_DEFAULT_WEEKS,
	CLOSE_STATS_MAX_WEEKS,
	SOLD_VIA,
	SOLD_VIA_TEXT_MAX,
} from "./trade-close";

/** Body of a manual close. Every field is optional: skipping still closes. */
export const closeAnswerSchema = z.object({
	soldVia: z.enum(SOLD_VIA).optional(),
	soldViaText: plainTextSchema(SOLD_VIA_TEXT_MAX, {
		singleLine: true,
	}).optional(),
});

export const closeStatsQuerySchema = z.object({
	weeks: z.coerce
		.number()
		.int()
		.min(1)
		.max(CLOSE_STATS_MAX_WEEKS)
		.default(CLOSE_STATS_DEFAULT_WEEKS),
});

const countsSchema = z.record(z.string(), z.number().int().nonnegative());

export const closeStatsWeekSchema = z.object({
	counts: countsSchema,
	total: z.number().int().nonnegative(),
	/** Monday of the week, UTC, as YYYY-MM-DD. */
	week: z.string(),
});

export const closeStatsSchema = z.object({
	from: z.string(),
	other: z.array(
		z.object({
			at: z.string(),
			source: z.enum(["titan", "tf2"]),
			text: z.string(),
		})
	),
	totals: z.object({
		all: countsSchema,
		tf2: countsSchema,
		titan: countsSchema,
	}),
	weeks: z.array(closeStatsWeekSchema),
});
export type CloseStats = z.infer<typeof closeStatsSchema>;
export type CloseStatsWeek = z.infer<typeof closeStatsWeekSchema>;
