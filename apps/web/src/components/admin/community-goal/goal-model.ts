// The words and typed numbers of the community goal page (#1284).
import {
	COMMUNITY_GOAL_MAX,
	type CommunityGoalNumbers,
	type CommunityGoalSource,
} from "@hype/contracts/community-goals";

import { formatNumberFull } from "@/lib/format";

export const SOURCE_TEXT: Record<CommunityGoalSource, string> = {
	fixed: "Fixed by staff",
	formula: "Automatic",
	pool: "The contract's own number",
	staff: "Set by staff for this week",
	start: "From the first days of this week",
};

export const SHARE_TEXT: Record<CommunityGoalNumbers["shareSource"], string> = {
	default: "Our starting guess: no past week tells yet.",
	measured: "Measured in the last weeks.",
	staff: "Set by staff.",
};

/** Why the players expected are not the players seen, or null. */
export function limitText(numbers: CommunityGoalNumbers): string | null {
	if (!numbers.limited) {
		return null;
	}
	return numbers.limited === "up"
		? "Raised: last week was much quieter than normal."
		: "Lowered: last week was much busier than normal.";
}

/** "1,240 players, 22.5% help, 2,400 points each" */
export const numbersText = (numbers: CommunityGoalNumbers): string =>
	`${formatNumberFull(numbers.players)} players, ${numbers.sharePercent}% help, ${formatNumberFull(numbers.pointsPerHelper)} points each`;

/** What a field holds: a number, null when empty, undefined when it is wrong. */
export function typedNumber(
	text: string,
	{ max, min, whole }: { max: number; min: number; whole: boolean }
): number | null | undefined {
	const clean = text.replaceAll(",", "").trim();
	if (clean === "") {
		return null;
	}
	const value = Number(clean);
	const ok =
		Number.isFinite(value) &&
		value >= min &&
		value <= max &&
		(!whole || Number.isInteger(value));
	return ok ? value : undefined;
}

export const GOAL_RANGE = { max: COMMUNITY_GOAL_MAX, min: 1, whole: true };
export const SHARE_RANGE = { max: 100, min: 0.1, whole: false };
