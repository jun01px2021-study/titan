// The staff vote: the one set of rules for everything the staff decide
// together. Bans (./ban-reviews.ts) and the Workshop (./workshop-reviews.ts)
// each keep their own settings, choices and pages; how many votes a side
// needs, how long a vote runs and who is reminded are the same for both
// (apps/server/src/services/admin/staff-vote.ts).
import { z } from "zod";

/** Defaults until root saves the settings of a kind of vote. */
export const STAFF_VOTE_DEFAULTS = {
	/** Fewest votes a side needs, whatever the share (capped at the voters). */
	minimum: 2,
	/** Share of the eligible staff a side needs, in percent. */
	percent: 30,
} as const;

export const STAFF_VOTE_LIMITS = {
	maxMinimum: 20,
	/** Shortest reason a vote or a root decision takes. */
	minReason: 10,
} as const;

/** Voters who have not voted are reminded once after this long. */
export const STAFF_VOTE_REMINDER_HOURS = 48;
/** An open vote past this goes to root (nothing changes until then). */
export const STAFF_VOTE_DUE_DAYS = 7;

export const STAFF_VOTE_STATUSES = ["open", "closed"] as const;
export type StaffVoteStatus = (typeof STAFF_VOTE_STATUSES)[number];

/** List order: open votes default to oldest first, decided ones to newest. */
export const STAFF_VOTE_SORTS = ["oldest", "newest"] as const;
export type StaffVoteSort = (typeof STAFF_VOTE_SORTS)[number];

export interface StaffVoteRules {
	minimum: number;
	percent: number;
}

/**
 * Votes one side needs: `percent` of the eligible staff, rounded up, at least
 * `minimum`, never more than there are voters. 0 when nobody may vote (then
 * only root can decide).
 */
export function requiredVotes(eligible: number, rules: StaffVoteRules): number {
	if (eligible <= 0) {
		return 0;
	}
	const share = Math.ceil((rules.percent / 100) * eligible - 1e-9);
	return Math.min(eligible, Math.max(rules.minimum, share, 1));
}

/** Why someone votes as they do, or why root decides without the vote. */
export const staffVoteReason = z
	.string()
	.trim()
	.min(STAFF_VOTE_LIMITS.minReason)
	.max(1000);

export const staffVoteRulesSchema = z.object({
	minimum: z.number().int().min(1).max(STAFF_VOTE_LIMITS.maxMinimum),
	percent: z.number().int().min(1).max(100),
});

/** Why the settings of a vote were changed. */
export const staffVoteSettingsReason = z.string().trim().min(3).max(500);

export const staffVotePerson = z.object({
	avatar: z.string().nullable(),
	id: z.string(),
	name: z.string(),
	/** Opens the player's profile card in the staff lists (#1071). */
	steamId: z.string().nullable(),
});
export type StaffVotePerson = z.infer<typeof staffVotePerson>;
