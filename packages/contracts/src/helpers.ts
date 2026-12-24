// Helper levels (#178): newcomers say who helped them, and every different
// newcomer raises the helper's level (the Helper steps of ./role-levels.ts).
// Request and response shapes of /api/core/helpers and /api/admin/helpers,
// and the rules both go by.
import { z } from "zod";

import { steamId64Schema } from "./tf2-shared/ids";

export const HELPER_RULES = {
	/** From this Helper level on, staff see the player as a candidate. */
	candidateLevel: 4,
	/** The most players one newcomer can thank. */
	maxThanks: 10,
	/** Play a newcomer needs before their thanks counts, idle time left out. */
	minPlaySeconds: 3600,
	/** A player is a newcomer for this many days after their first game. */
	newcomerDays: 30,
} as const;

const count = z.number().int().min(0);
const isoDate = z.string();
const level = z.number().int().min(0).max(5);

export const thankHelperSchema = z.object({ steamId: steamId64Schema });

/** One player you thanked. `player` is the site's player card. */
const thanksSchema = z.object({
	createdAt: isoDate,
	player: z.looseObject({ name: z.string(), steamId: z.string() }),
});

export const helpersOverviewSchema = z.object({
	/** Your own helping: different newcomers, and the level shown (0 = none). */
	mine: z.object({ count, level }),
	/** Whether you can thank a helper now; `reason` says why not. */
	newcomer: z.object({
		can: z.boolean(),
		/** Thanks you have left. */
		left: count,
		reason: z.string().nullable(),
	}),
	rules: z.object({
		maxThanks: count,
		minPlaySeconds: count,
		newcomerDays: count,
	}),
	/** Whom you thanked, newest first. */
	thanks: z.array(thanksSchema),
});

/** The overview with the player card the caller works with. */
export interface HelpersOverview<Player>
	extends Omit<z.infer<typeof helpersOverviewSchema>, "thanks"> {
	thanks: { createdAt: string; player: Player }[];
}

const person = z.object({
	avatar: z.string().nullable(),
	id: z.string(),
	name: z.string(),
	steamId: z.string().nullable(),
});

const helperCandidateSchema = z.object({
	/** Staff set the level by hand, higher than the count. */
	byHand: z.boolean(),
	/** Different newcomers who thanked them, banned ones left out. */
	count,
	lastThanksAt: isoDate.nullable(),
	level,
	user: person,
});
export type HelperCandidate = z.infer<typeof helperCandidateSchema>;

export const helperCandidatesSchema = z.object({
	items: z.array(helperCandidateSchema),
	/** The least level of the list. */
	minLevel: level,
});
export type HelperCandidates = z.infer<typeof helperCandidatesSchema>;

export const helperThankersSchema = z.object({
	/** The newest first, at most 50. */
	items: z.array(
		z.object({
			/** A banned newcomer does not count. */
			banned: z.boolean(),
			createdAt: isoDate,
			user: person,
		})
	),
});
export type HelperThankers = z.infer<typeof helperThankersSchema>;
