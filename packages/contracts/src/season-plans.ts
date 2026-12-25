// What staff set for a season ahead of time (#534): a name of its own, the
// boss of the season and the amounts of its community goal. The dates stay on
// the month clock. Nothing set means what the site always did: "Season N",
// both bosses and an automatic goal. GET /api/progression/admin/season-plans
// and PUT /api/progression/admin/season-plans/:number.
import { z } from "zod";

import { staffReasonSchema } from "./admin";
import {
	SEASON_GOAL_TRACKS,
	type SeasonGoalAmounts,
	type SeasonGoalTrackId,
} from "./season-goal";

/** The running season and this many after it can be changed. */
export const SEASON_PLANS_AHEAD = 3;

/**
 * The boss that comes on Orange maps this season; `any` picks one of both each
 * time. The game contract has the same list (`SEASONAL_BOSS_PICKS`). The
 * Horseless Headless Horsemann is not on it: it crashes game servers.
 */
export const SEASON_BOSSES = ["any", "monoculus", "merasmus"] as const;
export type SeasonBoss = (typeof SEASON_BOSSES)[number];

export const SEASON_NAME_LIMITS = { max: 40, min: 3 } as const;

/** The highest amount of one track, for every track. */
export const SEASON_GOAL_MOST = 1_000_000_000_000;

/** The lowest amount of a track, as for an automatic goal. */
export const seasonGoalLeast = (id: SeasonGoalTrackId): number =>
	SEASON_GOAL_TRACKS.find((track) => track.id === id)?.least ?? 1;

/** Letters and numbers of any language, and the signs a name needs. */
const NAME_RE = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} '’&:!?.,()+-]*$/u;
const NUMBERED_RE = /^season\s*\d+$/i;

/** What is wrong with a season's own name, or null when it is fine. */
export function seasonNameProblem(name: string): string | null {
	const { max, min } = SEASON_NAME_LIMITS;
	if (name.length < min || name.length > max) {
		return `Use ${min} to ${max} characters.`;
	}
	if (!NAME_RE.test(name)) {
		return "Use letters, numbers, spaces and simple punctuation.";
	}
	return NUMBERED_RE.test(name)
		? "Leave the name empty for the numbered one."
		: null;
}

const seasonOwnNameSchema = z
	.string()
	.trim()
	.superRefine((name, ctx) => {
		const message = seasonNameProblem(name);
		if (message) {
			ctx.addIssue({ code: "custom", message });
		}
	});

const goalInput = (id: SeasonGoalTrackId) =>
	z.number().int().min(seasonGoalLeast(id)).max(SEASON_GOAL_MOST);

/** Every setting of one season; null is the automatic one. */
export const seasonPlanInputSchema = staffReasonSchema.extend({
	boss: z.enum(SEASON_BOSSES),
	goals: z
		.object({
			healing: goalInput("healing"),
			kills: goalInput("kills"),
			rounds: goalInput("rounds"),
		})
		.nullable(),
	name: seasonOwnNameSchema.nullable(),
});
export type SeasonPlanInput = z.infer<typeof seasonPlanInputSchema>;

const amountsSchema: z.ZodType<SeasonGoalAmounts> = z.object({
	healing: z.number(),
	kills: z.number(),
	rounds: z.number(),
});

export const seasonPlanSchema = z.object({
	boss: z.enum(SEASON_BOSSES),
	endsAt: z.string(),
	/** The goal once it is made: from then on it can no longer change. */
	goalMade: amountsSchema.nullable(),
	/** The amounts staff set; null is the automatic goal. */
	goals: amountsSchema.nullable(),
	/** The name in force: its own, or "Season N". */
	name: z.string(),
	number: z.number().int(),
	/** The name staff gave it, or null. */
	ownName: z.string().nullable(),
	running: z.boolean(),
	startsAt: z.string(),
});
export type SeasonPlan = z.infer<typeof seasonPlanSchema>;

/** The running season first; empty before Season 1. */
export const seasonPlansSchema = z.object({
	items: z.array(seasonPlanSchema),
});
export type SeasonPlans = z.infer<typeof seasonPlansSchema>;
