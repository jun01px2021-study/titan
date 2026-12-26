// Whether new players get in, stay and come back (titantf/titan#2091), for the
// staff page /admin/retention. Totals of whole UTC days, no players: a daily
// job saves them, because the play time they come from is deleted after 40 days.
import { z } from "zod";

import { DAY_MS, utcDay } from "./utc-day";

/** The first day with play time on record. */
export const PLAYER_RETURN_SINCE = "2026-12-13";

/** Seconds on a team or watching that count as having got in. */
export const GOT_IN_SECONDS = 60;
/** Seconds played, not AFK, that count as a player who stayed. */
export const STAYED_SECONDS = 600;
/** Seconds played, not AFK, on a later day that count as having come back. */
export const CAME_BACK_SECONDS = 60;

export const BACK_WINDOWS = [1, 3, 7] as const;
export type BackWindow = (typeof BACK_WINDOWS)[number];
export const LAST_BACK_WINDOW = 7;

/** A group under this size shows its count and no percent. */
export const SMALL_GROUP = 20;

/**
 * - `new`:       no join on record before the day.
 * - `returning`: a join on record from before.
 */
export const PLAYER_SEGMENTS = ["new", "returning"] as const;
export type PlayerSegment = (typeof PLAYER_SEGMENTS)[number];

/** Whether the player had the launcher at the join; `unknown`: not recorded. */
export const LAUNCHER_FILTERS = ["yes", "no", "unknown"] as const;
export type LauncherFilter = (typeof LAUNCHER_FILTERS)[number];

export const PLAYER_RETURN_DAYS = [30, 90, 365] as const;

/** `days` later than `day`, both `YYYY-MM-DD`. */
export const dayAfter = (day: string, days: number): string =>
	utcDay(new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS));

/**
 * Whether a count made at `countedAt` saw every day of the window: back within
 * 3 days of the 13th is known once the 16th is over.
 */
export const windowOver = (
	day: string,
	window: BackWindow,
	countedAt: Date
): boolean =>
	countedAt.getTime() >= Date.parse(`${dayAfter(day, window + 1)}T00:00:00Z`);

/** `GET /api/admin/retention` */
export const playerReturnQuerySchema = z.object({
	days: z.coerce
		.number()
		.refine(
			(days) => (PLAYER_RETURN_DAYS as readonly number[]).includes(days),
			"Use 30, 90 or 365 days"
		)
		.default(PLAYER_RETURN_DAYS[0]),
	launcher: z.enum(LAUNCHER_FILTERS).optional(),
	map: z.string().min(1).max(128).optional(),
	mode: z.string().min(1).max(64).optional(),
	/** A game server's id. */
	server: z
		.string()
		.regex(/^[a-f0-9]{24}$/, "Invalid id")
		.optional(),
});
export type PlayerReturnQuery = z.infer<typeof playerReturnQuerySchema>;

const count = z.number().int();

/** Players of one day and segment, each counted once, at their first join. */
export const playerReturnCountsSchema = z.object({
	/** Of those who got in: played again within 1, 3 and 7 days. */
	back1: count,
	back3: count,
	back7: count,
	connected: count,
	gotIn: count,
	played10: count,
});
export type PlayerReturnCounts = z.infer<typeof playerReturnCountsSchema>;

/** Joins, not players. */
export const joinLoadingSchema = z.object({
	/** Joins that ended before the player was in the game. */
	left: count,
	/** Median seconds from connecting to being in the game; null: none known. */
	medianSeconds: z.number().nullable(),
	/** Joins with a recorded result; 0 before recording began. */
	recorded: count,
});
export type JoinLoading = z.infer<typeof joinLoadingSchema>;

const segments = <T extends z.ZodType>(schema: T) =>
	z.object({ new: schema, returning: schema });

export const playerReturnDaySchema = z.object({
	/** Which of the windows are over; the count of the others still rises. */
	complete: z.object({
		back1: z.boolean(),
		back3: z.boolean(),
		back7: z.boolean(),
	}),
	day: z.string(),
	loading: segments(joinLoadingSchema),
	players: segments(playerReturnCountsSchema),
});
export type PlayerReturnDay = z.infer<typeof playerReturnDaySchema>;

export const referralWeekSchema = z.object({
	/** Closed without a reward: over a limit, or the player did not stay. */
	closed: count,
	/** Players who joined with a friend's link. */
	invited: count,
	paid: count,
	/** The number of days of the week in the count (7: the whole week). */
	days: count,
	waiting: count,
	/** The Monday it starts on. */
	week: z.string(),
});
export type ReferralWeek = z.infer<typeof referralWeekSchema>;

export const playerReturnSchema = z.object({
	/** Oldest first. A day that was never counted is not in the list. */
	days: z.array(playerReturnDaySchema),
	from: z.string(),
	/** The whole period. */
	loading: segments(joinLoadingSchema),
	/** What can be picked in these days, by name. */
	options: z.object({
		maps: z.array(z.string()),
		modes: z.array(z.string()),
		servers: z.array(z.object({ id: z.string(), name: z.string() })),
	}),
	/** Newest first. The filters do not change these. */
	referrals: z.array(referralWeekSchema),
	to: z.string(),
	/** When the newest day was counted (ISO, UTC); null: nothing saved yet. */
	updatedAt: z.string().nullable(),
});
export type PlayerReturn = z.infer<typeof playerReturnSchema>;
