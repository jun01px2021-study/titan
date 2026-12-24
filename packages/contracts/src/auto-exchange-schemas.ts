// Wire schemas of the automatic gem exchange (titantf/titan#243). Types,
// limits and the schedule itself are in ./auto-exchange (free of zod).
import { z } from "zod";

import {
	AUTO_EXCHANGE_MAX_GEMS,
	AUTO_EXCHANGE_MIN_THRESHOLD,
	AUTO_EXCHANGE_RUN_STATES,
	AUTO_EXCHANGE_STATUSES,
} from "./auto-exchange";

const hourSchema = z.number().int().min(0).max(23);

export const autoExchangeRuleSchema = z.discriminatedUnion("kind", [
	z.object({ hour: hourSchema, kind: z.literal("daily") }),
	z.object({
		hour: hourSchema,
		kind: z.literal("weekly"),
		weekday: z.number().int().min(0).max(6),
	}),
	z.object({
		kind: z.literal("threshold"),
		threshold: z
			.number()
			.int()
			.min(AUTO_EXCHANGE_MIN_THRESHOLD)
			.max(AUTO_EXCHANGE_MAX_GEMS),
	}),
]);

/** PUT /exchange/auto: turn it on with this rule, or off. */
export const autoExchangeRequestSchema = z
	.discriminatedUnion("on", [
		z.object({
			keep: z.number().int().min(0).max(AUTO_EXCHANGE_MAX_GEMS),
			on: z.literal(true),
			/** The rate (cents for one gem) the player saw and agreed to. */
			rateCents: z.number().int().positive(),
			rule: autoExchangeRuleSchema,
		}),
		z.object({ on: z.literal(false) }),
	])
	.refine(
		(body) =>
			!body.on ||
			body.rule.kind !== "threshold" ||
			body.rule.threshold > body.keep,
		{ message: "Wait for more gems than you keep", path: ["rule"] }
	);

const timeSchema = z.iso.datetime();

/** GET and PUT /exchange/auto. */
export const autoExchangeViewSchema = z.object({
	history: z.array(
		z.object({
			at: timeSchema,
			creditsCents: z.number().int(),
			gems: z.number().int(),
			id: z.string(),
			message: z.string().nullable(),
			state: z.enum(AUTO_EXCHANGE_RUN_STATES),
		})
	),
	rateCents: z.number().int(),
	setting: z
		.object({
			keep: z.number().int(),
			nextRunAt: timeSchema.nullable(),
			pausedReason: z.string().nullable(),
			rule: autoExchangeRuleSchema,
			status: z.enum(AUTO_EXCHANGE_STATUSES),
		})
		.nullable(),
});
