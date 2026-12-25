/**
 * The numbers behind the Maniac titles (#779) and the staff view of them:
 * request and response schemas of `/api/titles/admin/maniacs`. The titles
 * themselves live zod free in ./maniac-titles.
 */
import { z } from "zod";

import { staffReasonSchema } from "./admin";
import { MANIAC_KINDS } from "./maniac-titles";

export const MANIAC_SETTINGS_PATH = "/api/titles/admin/maniacs";

/**
 * What staff may set. A day of active time is kept for 40 days, and the grace
 * reads as many days again as it lasts: window + grace stay under that.
 */
export const MANIAC_LIMITS = {
	graceDays: { max: 7, min: 0 },
	minHolders: { max: 25, min: 1 },
	minMinutesPerDay: { max: 240, min: 1 },
	topPlayers: { max: 100, min: 1 },
	windowDays: { max: 30, min: 1 },
} as const;
export type ManiacNumber = keyof typeof MANIAC_LIMITS;

const whole = (name: ManiacNumber) =>
	z.number().int().min(MANIAC_LIMITS[name].min).max(MANIAC_LIMITS[name].max);

export const maniacSettingsSchema = z.object({
	/** Off: no title and no role is given or taken. */
	enabled: z.boolean(),
	/** Days a holder keeps the title after they last qualified. */
	graceDays: whole("graceDays"),
	/** Fewer qualifying players than this: nobody gets the title. */
	minHolders: whole("minHolders"),
	/** Active minutes needed per recorded day of the window. */
	minMinutesPerDay: whole("minMinutesPerDay"),
	/** The most players one title goes to. */
	topPlayers: whole("topPlayers"),
	/** Days of play that count, up to and including yesterday (UTC). */
	windowDays: whole("windowDays"),
});
export type ManiacSettings = z.infer<typeof maniacSettingsSchema>;

/** Until an admin saves others: 10 hours in 30 days, once 30 are recorded. */
export const MANIAC_DEFAULTS: ManiacSettings = {
	enabled: false,
	graceDays: 7,
	minHolders: 3,
	minMinutesPerDay: 20,
	topPlayers: 25,
	windowDays: 30,
};

/** PUT /api/titles/admin/maniacs (admin). */
export const maniacSettingsInputSchema = maniacSettingsSchema.extend({
	reason: staffReasonSchema.shape.reason,
});
export type ManiacSettingsInput = z.infer<typeof maniacSettingsInputSchema>;

/** One title in the staff view: what the numbers would give today. */
export const maniacPreviewSchema = z.object({
	/** Enough players qualify: it is given out (while switched on). */
	given: z.boolean(),
	/** Players who hold it now. */
	holders: z.number().int(),
	id: z.string(),
	kind: z.enum(MANIAC_KINDS),
	/** Active minutes of the last player inside, null when nobody is. */
	lowestMinutes: z.number().int().nullable(),
	name: z.string(),
	/** Players over the minimum, at most `topPlayers`. */
	qualified: z.number().int(),
});
export type ManiacPreview = z.infer<typeof maniacPreviewSchema>;

/** GET and PUT /api/titles/admin/maniacs. */
export const maniacAdminSchema = z.object({
	/** Active minutes needed today: minutes per day × recorded days. */
	minimumMinutes: z.number().int(),
	/** Days of the window that have any active time. */
	recordedDays: z.number().int(),
	settings: maniacSettingsSchema,
	/** Titles somebody qualifies for or holds. */
	titles: z.array(maniacPreviewSchema),
	/** Null: never saved, the defaults apply. */
	updatedAt: z.string().nullable(),
});
export type ManiacAdmin = z.infer<typeof maniacAdminSchema>;
