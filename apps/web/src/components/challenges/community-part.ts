import {
	COMMUNITY_GOAL_REWARD,
	COMMUNITY_REWARD_TOP,
	communityGoalText,
	communityPlaceReward,
} from "@hype/contracts/community-rewards";

import type { CommunityPart } from "./types";

/**
 * What the viewer's part of the community week earns, in one or two plain
 * sentences: on the community goal page and the home page's card. `byPlace`
 * is false for a week from before the rewards by place (#1406), which has no
 * `multiplier` (#148) either.
 */
export function partText(
	you: CommunityPart,
	{
		byPlace,
		done,
		multiplier = 1,
	}: { byPlace: boolean; done: boolean; multiplier?: number }
): string {
	const helped = you.points > 0;
	if (!byPlace) {
		if (done) {
			return `Goal reached. Everyone who helped before it got a ${COMMUNITY_GOAL_REWARD}.`;
		}
		return helped
			? `You helped. Your ${COMMUNITY_GOAL_REWARD} comes when the goal reaches 100%.`
			: `Play on our servers this week to earn the ${COMMUNITY_GOAL_REWARD}.`;
	}
	if (!helped) {
		return done
			? `Goal reached. Help before the week ends and you still get ${communityGoalText(multiplier)}, and more in the top ${COMMUNITY_REWARD_TOP}.`
			: `Play on our servers this week to earn ${communityGoalText(multiplier)}, and more in the top ${COMMUNITY_REWARD_TOP}.`;
	}
	const reward = communityPlaceReward(you.rank, multiplier);
	if (!reward) {
		// Points without a place: left out of the seasons by staff.
		return "This account is left out of the places and rewards.";
	}
	return done
		? `Goal reached. Your place earns ${reward} in all. What is still to come is paid when the week ends, and places can change until then.`
		: `If the goal is met, your place earns ${reward}. Places can change until the week ends.`;
}
