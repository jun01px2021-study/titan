// The welcome boost (titantf/titan#1716): extra XP on the game servers for a
// new player, or for one who comes back after a long break. A new player also
// gets credits to start and extra credits for playing. The server gives it by
// itself on the join (services/welcome-boost); clients only show it.
import { z } from "zod";

export { boostTimeLeft, welcomeBonusText } from "./welcome-boost-time";

export const WELCOME_BOOST_KINDS = ["new", "returning"] as const;
export type WelcomeBoostKind = (typeof WELCOME_BOOST_KINDS)[number];

const whole = (fallback: number, min: number, max: number) =>
	z.number().int().min(min).max(max).default(fallback);

/** Every number of the boost, set on the admin page (servers config, `welcomeBoost`). */
export const welcomeBoostRulesSchema = z.object({
	/** Days without a game on our servers that make a player a returning one. */
	breakDays: whole(365, 30, 3650),
	/** The credit part for new players. Off: none is given, and unpaid starts wait. */
	creditsOn: z.boolean().default(false),
	/** Off: no new boosts. The ones already given run to their end. */
	enabled: z.boolean().default(false),
	/** Extra credits in percent, on credits earned by playing. */
	newCreditPercent: whole(50, 0, 1000),
	newDays: whole(7, 1, 30),
	/** Extra XP in percent of the base XP, added to the other boosts. */
	newPercent: whole(50, 0, 1000),
	returningDays: whole(7, 1, 30),
	returningPercent: whole(50, 0, 1000),
	/** Credits a new player starts with, in dollars. */
	startCredits: whole(1000, 0, 10_000),
	/** Minutes of active play before they get them. */
	startMinutes: whole(10, 1, 600),
});
export type WelcomeBoostRules = z.infer<typeof welcomeBoostRulesSchema>;

export const WELCOME_BOOST_DEFAULT_RULES: WelcomeBoostRules =
	welcomeBoostRulesSchema.parse({});

/** The boost a player has now, on `GET /api/core/me`. */
export interface MeWelcomeBoost {
	/** Extra credits in percent. */
	creditPct?: number;
	/** Credits can be spent but not sent or traded until `until`. */
	creditsLocked?: boolean;
	kind: WelcomeBoostKind;
	/** Extra XP in percent. */
	pct: number;
	/** ISO time it ends. */
	until: string;
}
