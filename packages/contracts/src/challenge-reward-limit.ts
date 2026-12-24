/**
 * The limit on challenge rewards (titantf/titan#219): how many finished
 * challenges pay a player per UTC day and per UTC week. Staff set it in the
 * Challenge Factory; with no number set there is no limit. A challenge
 * finished over the limit counts as done, but pays nothing, then or later.
 * Zod free: client bundles import it.
 */
import { formatLeft } from "./guilds-week";
import { DAY_MS } from "./utc-day";

export const REWARD_SPANS = ["day", "week"] as const;
export type RewardSpan = (typeof REWARD_SPANS)[number];

/** The highest limit staff can set. */
export const MAX_REWARD_LIMIT = 1000;

/** The limits staff set. null: no limit. */
export interface RewardLimits {
	perDay: number | null;
	perWeek: number | null;
}

/** The rewards of one player in one day or week. */
export interface RewardSpanUse {
	limit: number;
	/** ISO time the count starts again. */
	resetsAt: string;
	used: number;
}

/** What a player got and may still get. A span without a limit is null. */
export type RewardAllowance = Record<RewardSpan, RewardSpanUse | null>;

const SPAN_WORDS: Record<RewardSpan, string> = {
	day: "today",
	week: "this week",
};

const SPAN_MS: Record<RewardSpan, number> = { day: DAY_MS, week: 7 * DAY_MS };

/** The span at `nowMs`: a page left open past a reset starts from 0 again. */
function countAt(use: RewardSpanUse, span: RewardSpan, nowMs: number) {
	const resetsAt = new Date(use.resetsAt).getTime();
	if (nowMs < resetsAt) {
		// A limit lowered during the day never reads "5 of 3".
		return { resetsAt, used: Math.min(use.used, use.limit) };
	}
	const spans = Math.floor((nowMs - resetsAt) / SPAN_MS[span]) + 1;
	return { resetsAt: resetsAt + spans * SPAN_MS[span], used: 0 };
}

/**
 * "3 of 3 rewards today, more in 4 h", or how many are left to get: "1 of 3
 * rewards today, 4 of 10 this week". null: there is no limit. With both spans
 * full the week is named, as it opens last.
 */
export function rewardLimitWords(
	allowance: RewardAllowance | null | undefined,
	nowMs: number
): { full: boolean; text: string } | null {
	const parts: string[] = [];
	for (const span of ["week", "day"] as const) {
		const use = allowance?.[span];
		if (!use) {
			continue;
		}
		const { resetsAt, used } = countAt(use, span, nowMs);
		const count = `${used} of ${use.limit}`;
		if (used >= use.limit) {
			return {
				full: true,
				text: `${count} rewards ${SPAN_WORDS[span]}, more in ${formatLeft(resetsAt - nowMs)}`,
			};
		}
		parts.unshift(
			`${count}${span === "day" || !allowance?.day ? " rewards" : ""} ${SPAN_WORDS[span]}`
		);
	}
	return parts.length > 0 ? { full: false, text: parts.join(", ") } : null;
}

/** On a finished challenge that paid nothing because of the limit. */
export const noRewardWords = (span: RewardSpan): string =>
	`No reward: the ${span === "day" ? "daily" : "weekly"} limit was reached`;
