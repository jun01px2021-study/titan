/**
 * Overtime (#1970): a community contract whose goal is met before its week
 * ends goes on. Every point after that fills the Overtime bar, and at every
 * stage everyone who helped in Overtime gets chests. The stages below are the
 * only copy: the server pays from them (or from the ones staff set for the
 * next week), and the site, the launcher, the game and the docs show them.
 * Import free apart from the rewards next to it, so a client component can
 * use it.
 */
import {
	type CommunityChests,
	communityRewardText,
	multiplyCommunityReward,
} from "./community-rewards";
import type { SeasonChestTier } from "./season-rewards";

/** One stage: at `share` percent of the goal, everyone gets these chests. */
export interface CommunityOvertimeStage {
	count: number;
	/** Points after the goal, in percent of the goal. */
	share: number;
	tier: SeasonChestTier;
}

/** The stages of a week staff did not change. Shares go up. */
export const COMMUNITY_OVERTIME_STAGES: readonly CommunityOvertimeStage[] = [
	{ count: 1, share: 50, tier: "uncommon" },
	{ count: 1, share: 100, tier: "rare" },
	{ count: 1, share: 150, tier: "rare" },
	{ count: 1, share: 200, tier: "epic" },
	{ count: 1, share: 300, tier: "legendary" },
];

/** What staff can set. */
export const COMMUNITY_OVERTIME_LIMITS = {
	count: { max: 5, min: 1 },
	share: { max: 1000, min: 1 },
	stages: { max: 5, min: 1 },
} as const;

/** A stage of one week: its points, and what it pays with the multiplier. */
export interface CommunityOvertimeTarget {
	chests: readonly CommunityChests[];
	/** Overtime points everyone needs together. */
	points: number;
	share: number;
	/** From 1. */
	stage: number;
}

/** A week in Overtime, as the site and the launcher get it. */
export interface CommunityOvertime {
	/** Points of everyone since the goal was met. */
	points: number;
	stages: CommunityOvertimeTarget[];
	startedAt: string;
}

/** The stages of a week with this goal, paid times its multiplier (#148). */
export const communityOvertimeTargets = (
	goal: number,
	stages: readonly CommunityOvertimeStage[],
	multiplier = 1
): CommunityOvertimeTarget[] =>
	stages.map(({ count, share, tier }, i) => ({
		chests: multiplyCommunityReward(
			{ chests: [{ count, tier }], gems: 0 },
			multiplier
		).chests,
		points: Math.max(1, Math.ceil((goal * share) / 100)),
		share,
		stage: i + 1,
	}));

/** How many stages these points reach. */
export const overtimeStagesReached = (
	stages: readonly Pick<CommunityOvertimeTarget, "points">[],
	points: number
): number => stages.filter((s) => points >= s.points).length;

/** The stage everyone plays for now; null once all are done. */
export const nextOvertimeStage = (
	overtime: Pick<CommunityOvertime, "points" | "stages">
): CommunityOvertimeTarget | null =>
	overtime.stages.find((s) => overtime.points < s.points) ?? null;

/** How full the bar is, in percent of the last stage. */
export function overtimePercent(
	overtime: Pick<CommunityOvertime, "points" | "stages">
): number {
	const last = overtime.stages.at(-1)?.points ?? 0;
	return last > 0
		? Math.min(100, Math.max(0, (overtime.points / last) * 100))
		: 0;
}

/** "1 Rare chest", "1 Rare chest and 1 Uncommon chest". */
export const overtimeStageText = (
	stage: Pick<CommunityOvertimeTarget, "chests">
): string => communityRewardText({ chests: stage.chests, gems: 0 });

/** "Next: stage 2 of 5 at 550 points, 1 Rare chest", or that all are done. */
export function overtimeNextText(
	overtime: Pick<CommunityOvertime, "points" | "stages">
): string {
	const next = nextOvertimeStage(overtime);
	return next
		? `Stage ${next.stage} of ${overtime.stages.length} at ${next.points.toLocaleString("en-US")} points: ${overtimeStageText(next)} for everyone who helps in Overtime.`
		: "All Overtime stages are done. Points still count for the places.";
}
