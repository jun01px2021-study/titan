/**
 * The bonus a community contract unlocks for everyone (#335): once its weekly
 * goal is met, every server gets more XP or more gems a drop for some hours.
 * It starts as an event with a boost, like every other server-wide boost, so
 * the limits below are those of one event: events never add up. Import free, so
 * a client component can use it; the schema is in ./community-goals.
 */

export const COMMUNITY_BONUS_KINDS = ["drops", "xp"] as const;
export type CommunityBonusKind = (typeof COMMUNITY_BONUS_KINDS)[number];

/** What staff can pick: extra gems a drop, or extra XP in percent. */
export const COMMUNITY_BONUS_LIMITS = {
	drops: { max: 3, min: 1 },
	hours: { max: 72, min: 1 },
	xp: { max: 200, min: 10 },
} as const;

export interface CommunityBonus {
	hours: number;
	kind: CommunityBonusKind;
	/** `xp`: percent. `drops`: gems. */
	strength: number;
}

/** The bonus of a week: `endsAt` is null until the goal is met. */
export interface CommunityWeekBonus extends CommunityBonus {
	endsAt: string | null;
}

/** "+100% XP" or "+2 gems a drop" */
export function communityBonusText({
	kind,
	strength,
}: Pick<CommunityBonus, "kind" | "strength">): string {
	return kind === "xp"
		? `+${strength}% XP`
		: `+${strength} ${strength === 1 ? "gem" : "gems"} a drop`;
}

/** "24 hours" */
export const communityBonusHours = ({ hours }: Pick<CommunityBonus, "hours">) =>
	`${hours} ${hours === 1 ? "hour" : "hours"}`;

/** Before the goal is met. */
export const communityBonusPromise = (bonus: CommunityBonus): string =>
	`When the goal is met, every server gets ${communityBonusText(bonus)} for ${communityBonusHours(bonus)}.`;

/** The moment it is met. */
export const communityBonusStarted = (bonus: CommunityBonus): string =>
	`Every server now gets ${communityBonusText(bonus)} for ${communityBonusHours(bonus)}.`;
