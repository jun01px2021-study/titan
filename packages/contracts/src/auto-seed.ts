// Auto seed (titantf/titan#1691): AFK and idle players who opted in move to the
// server that needs players most, for more XP. The server picks, reserves and
// limits; the game plugin and the launcher only follow the answer.
//
// POST /api/servers/auto-seed/next  { current, pings } -> AutoSeedAnswer
// POST /api/servers/auto-seed/stop  -> { ok: true }
import { z } from "zod";

/** The player setting (`player-settings.ts`), off by default. It covers moves in game. */
export const AUTO_SEED_SETTING = "autoSeed";

/** The launcher never asks more often than this. */
export const AUTO_SEED_MIN_ASK_SECONDS = 60;

export const AUTO_SEED_ACTIONS = ["stay", "move", "none"] as const;

/** Why the answer is what it is. Clients show their own text for each. */
export const AUTO_SEED_REASONS = [
	/** move: that server needs players most. */
	"needed",
	/** stay: this server still needs you. */
	"helping",
	/** stay: this server is busy enough, but no other one needs players now. */
	"noBetterServer",
	/** stay: not here long enough yet (20 minutes). */
	"minStay",
	/** stay (none when on no server): the moves of this hour are used up. */
	"hourlyLimit",
	/** stay: a wave or round is running; the move comes after it. */
	"roundRunning",
	/** stay: the player is back and playing. */
	"playing",
	/** none: no server can be joined now. */
	"noServer",
	/** none: this account already seeds from the launcher (game only). */
	"launcher",
	/** none: Auto seed is switched off for everyone. */
	"off",
] as const;
export type AutoSeedReason = (typeof AUTO_SEED_REASONS)[number];

const serverId = z.string().regex(/^[0-9a-f]{24}$/);

export const autoSeedNextInputSchema = z.object({
	/** The server the player is on, null when on none (or not known). */
	current: serverId.nullable(),
	/** This player's ping to each server in ms. A server left out counts as unknown, not as high. */
	pings: z.record(serverId, z.number().int().min(0).max(5000)).default({}),
});
export type AutoSeedNextInput = z.infer<typeof autoSeedNextInputSchema>;

/** The extra XP on the server of the answer (or the current one for `stay`). */
export const autoSeedBoostSchema = z.object({
	/** People playing there now; AFK, idle and bots left out. */
	activePlayers: z.number().int().nonnegative(),
	/** The boost ends when this many people play there (half the slots). */
	endsAtPlayers: z.number().int().positive(),
	/** Extra Time Played XP in percent, on top of all other boosts. 0 = daily limit reached. */
	percent: z.number().int().nonnegative(),
	/** Boost XP this account can still get today (UTC). */
	xpLeftToday: z.number().int().nonnegative(),
});
export type AutoSeedBoost = z.infer<typeof autoSeedBoostSchema>;

export const autoSeedAnswerSchema = z.object({
	action: z.enum(AUTO_SEED_ACTIONS),
	/** null when that server gives no extra XP now. */
	boost: autoSeedBoostSchema.nullable(),
	/** ISO time to ask again, at least 60 seconds away. */
	checkAgainAt: z.string(),
	reason: z.enum(AUTO_SEED_REASONS),
	/** ISO time until which the place is kept, for `move`; else null. */
	reservedUntil: z.string().nullable(),
	/** Where to go (`move`) or where the player is (`stay`); null for `none`. Never an address. */
	server: z.object({ id: serverId, name: z.string() }).nullable(),
});
export type AutoSeedAnswer = z.infer<typeof autoSeedAnswerSchema>;

const whole = (fallback: number, min: number, max: number) =>
	z.number().int().min(min).max(max).default(fallback);

/** Every number of Auto seed, set on the admin page (servers config, `autoSeed`). */
export const autoSeedRulesSchema = z.object({
	/** Most boost XP one account can get per UTC day, so it never beats playing. */
	boostDailyXp: whole(3000, 0, 50_000),
	/** The boost on an empty server, in percent of the base Time Played XP. */
	boostMaxPercent: whole(100, 0, 1000),
	/** A server needs no more help from this share of its slots, in percent (AFK players and bots not counted). */
	busyPercent: whole(50, 10, 100),
	/** Off: nobody is moved and no boost is paid. */
	enabled: z.boolean().default(true),
	/** Most moves of one account in an hour. */
	maxMovesPerHour: whole(2, 1, 20),
	/** A server the player has a higher ping to is left out. */
	maxPingMs: whole(120, 20, 1000),
	/** Most Auto seed players on one server, places kept for them included. */
	maxSeedersPerServer: whole(6, 1, 50),
	/** Least time on a server before the next move. */
	minStayMinutes: whole(20, 1, 240),
	/** How long a place is kept for a player on the way. */
	reserveSeconds: whole(180, 60, 900),
});
export type AutoSeedRules = z.infer<typeof autoSeedRulesSchema>;

export const AUTO_SEED_DEFAULT_RULES: AutoSeedRules = autoSeedRulesSchema.parse(
	{}
);
