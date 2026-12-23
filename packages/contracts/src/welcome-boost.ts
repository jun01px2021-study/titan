// The welcome boost (titantf/titan#1716): extra XP on the game servers for a
// new player, or for one who comes back after a long break. The server gives
// it by itself on the join (services/welcome-boost); clients only show it.
import { z } from "zod";

export const WELCOME_BOOST_KINDS = ["new", "returning"] as const;
export type WelcomeBoostKind = (typeof WELCOME_BOOST_KINDS)[number];

const whole = (fallback: number, min: number, max: number) =>
	z.number().int().min(min).max(max).default(fallback);

/** Every number of the boost, set on the admin page (servers config, `welcomeBoost`). */
export const welcomeBoostRulesSchema = z.object({
	/** Days without a game on our servers that make a player a returning one. */
	breakDays: whole(365, 30, 3650),
	/** Off: no new boosts. The ones already given run to their end. */
	enabled: z.boolean().default(false),
	newDays: whole(7, 1, 30),
	/** Extra XP in percent of the base XP, added to the other boosts. */
	newPercent: whole(50, 0, 1000),
	returningDays: whole(7, 1, 30),
	returningPercent: whole(50, 0, 1000),
});
export type WelcomeBoostRules = z.infer<typeof welcomeBoostRulesSchema>;

export const WELCOME_BOOST_DEFAULT_RULES: WelcomeBoostRules =
	welcomeBoostRulesSchema.parse({});

/** The boost a player has now, on `GET /api/core/me`. */
export interface MeWelcomeBoost {
	kind: WelcomeBoostKind;
	/** Extra XP in percent. */
	pct: number;
	/** ISO time it ends. */
	until: string;
}

const MINUTE_MS = 60_000;
const HOUR_MINUTES = 60;
const DAY_MINUTES = 24 * HOUR_MINUTES;

/** "6d 23h", "5h 12m", "12m"; "" once it is over. As `!boosts` shows it. */
export function boostTimeLeft(until: string, now: number): string {
	const ms = Date.parse(until) - now;
	if (!(ms > 0)) {
		return "";
	}
	const minutes = Math.max(1, Math.floor(ms / MINUTE_MS));
	const days = Math.floor(minutes / DAY_MINUTES);
	const hours = Math.floor((minutes % DAY_MINUTES) / HOUR_MINUTES);
	const rest = minutes % HOUR_MINUTES;
	const parts = days > 0 ? [`${days}d`] : [];
	if (hours > 0) {
		parts.push(`${hours}h`);
	}
	if (days === 0 && rest > 0) {
		parts.push(`${rest}m`);
	}
	return parts.join(" ");
}
