/**
 * Player hire (#1758): request and response schemas of `/api/hire` (offers,
 * my job, ask, answer, end, staff list and settings). The limits and the money
 * split live zod free in ./hire-rules.
 */
import { z } from "zod";

import { staffReasonSchema } from "./admin";
import {
	HIRE_ENDS,
	HIRE_KINDS,
	HIRE_STATUSES,
	HIRE_WAITS,
	HIRE_LIMITS as L,
} from "./hire-rules";

export * from "./hire-rules";

const objectIdString = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id");
const minutes = z.number().int().min(L.minMinutes).max(L.maxMinutes);
const price = z.number().int().min(L.minPrice).max(L.maxPrice);

/* --------------------------------- inputs ---------------------------------- */

/** POST /api/hire/offer: one offer per player, a new one replaces the old. */
export const hireOfferInputSchema = z
	.object({
		kind: z.enum(HIRE_KINDS),
		maxMinutes: minutes,
		minMinutes: minutes,
		note: z
			.string()
			.max(L.noteMax * 4)
			.default(""),
		pricePerMinute: price,
	})
	.refine((o) => o.minMinutes <= o.maxMinutes, {
		message: "The shortest time must not be longer than the longest time.",
		path: ["minMinutes"],
	});
export type HireOfferInput = z.input<typeof hireOfferInputSchema>;

/** POST /api/hire/ask: the price and fee the player saw are part of the deal. */
export const hireAskInputSchema = z.object({
	feePercent: z.number().int().min(0).max(100),
	minutes,
	offerId: objectIdString,
	pricePerMinute: price,
});
export type HireAskInput = z.infer<typeof hireAskInputSchema>;

/** POST /api/hire/jobs/:id/answer */
export const hireAnswerInputSchema = z.object({ accept: z.boolean() });

export const hireJobIdParamSchema = z.object({ id: objectIdString });

/** PUT /api/hire/admin/settings (root). */
export const hireSettingsSchema = z.object({
	feePercent: z.number().int().min(0).max(L.maxFeePercent),
});
export type HireSettings = z.infer<typeof hireSettingsSchema>;
export const hireSettingsInputSchema = hireSettingsSchema.extend({
	reason: staffReasonSchema.shape.reason,
});
export type HireSettingsInput = z.infer<typeof hireSettingsInputSchema>;
export const hireSettingsResponseSchema = hireSettingsSchema.extend({
	updatedAt: z.string().nullable(),
});
export type HireSettingsResponse = z.infer<typeof hireSettingsResponseSchema>;

/** GET /api/hire/admin/jobs */
export const HIRE_ADMIN_TABS = ["open", "ended"] as const;
export const hireAdminQuerySchema = z.object({
	cursor: z.string().max(200).optional(),
	tab: z.enum(HIRE_ADMIN_TABS).default("open"),
});
export type HireAdminQuery = z.infer<typeof hireAdminQuerySchema>;

/* -------------------------------- responses -------------------------------- */

export const hirePlayerSchema = z.object({
	avatar: z.string(),
	name: z.string(),
	steamId: z.string(),
});
export type HirePlayer = z.infer<typeof hirePlayerSchema>;

export const hireOfferSchema = z.object({
	id: z.string(),
	kind: z.enum(HIRE_KINDS),
	maxMinutes: z.number().int(),
	minMinutes: z.number().int(),
	note: z.string(),
	/** On the Idle server right now: only then it can be taken. */
	online: z.boolean(),
	player: hirePlayerSchema,
	pricePerMinute: z.number().int(),
	/** Trade reputation (#1695), 0 without ratings. */
	reputation: z.number(),
});
export type HireOfferView = z.infer<typeof hireOfferSchema>;

export const hireJobSchema = z.object({
	/** ISO time until which an ask can be answered. */
	answerBy: z.string(),
	/** Who asked; the other one answers. */
	askerSteamId: z.string(),
	createdAt: z.string(),
	endedAt: z.string().nullable(),
	endedWhy: z.enum(HIRE_ENDS).nullable(),
	feeGems: z.number().int(),
	feePercent: z.number().int(),
	/** Taken from the hirer when the job was accepted, 0 before that. */
	heldGems: z.number().int(),
	hirer: hirePlayerSchema,
	id: z.string(),
	minutes: z.number().int(),
	/** To the target after the fee: so far while open, final when done. */
	paidGems: z.number().int(),
	pricePerMinute: z.number().int(),
	refundedGems: z.number().int(),
	status: z.enum(HIRE_STATUSES),
	target: hirePlayerSchema,
	totalGems: z.number().int(),
	/** ISO time at which a stopped job ends. */
	waitUntil: z.string().nullable(),
	waitWhy: z.enum(HIRE_WAITS).nullable(),
	workedSeconds: z.number().int(),
});
export type HireJobView = z.infer<typeof hireJobSchema>;

/** GET /api/hire */
export const hireBoardSchema = z.object({
	feePercent: z.number().int(),
	offers: z.array(hireOfferSchema),
});
export type HireBoard = z.infer<typeof hireBoardSchema>;

/** GET /api/hire/mine */
export const hireMineSchema = z.object({
	/** Asks waiting for a yes: mine and those sent to me. */
	asks: z.array(hireJobSchema),
	gems: z.number().int(),
	history: z.array(hireJobSchema),
	/** The job with my gems or my time in it. */
	job: hireJobSchema.nullable(),
	offer: hireOfferSchema.nullable(),
	/** Why I may not do it (empty: I may). */
	reasons: z.object({
		hirer: z.array(z.string()),
		target: z.array(z.string()),
	}),
});
export type HireMine = z.infer<typeof hireMineSchema>;

export const hireOfferResultSchema = z.object({
	offer: hireOfferSchema.nullable(),
});
export const hireJobResultSchema = z.object({ job: hireJobSchema });

export const hireAdminJobsSchema = z.object({
	items: z.array(hireJobSchema),
	nextCursor: z.string().nullable(),
});
export type HireAdminJobs = z.infer<typeof hireAdminJobsSchema>;
