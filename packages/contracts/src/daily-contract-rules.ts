/**
 * The rules of a daily contract that staff make on the website (#1699),
 * without zod so the editor can read them: the limits of every number, how
 * often one drops, and the goal range. The server checks all of it again.
 */
import type { PlayerContractLawClass } from "./player-contract-rules";

export const DAILY_CONTRACT_LIMITS = {
	battlepassXpMax: 100,
	descriptionMax: 500,
	gemsMax: 1000,
	/** The highest goal of all; an objective that counts events ends lower. */
	goalMax: 1_000_000,
	/** 30 days. */
	timeLimitHoursMax: 720,
	xpMax: 20_000,
} as const;

const COUNT_GOAL_MAX = 10_000;

/** Goal range: an amount (damage, healing) goes higher than a count. */
export const dailyGoalRange = (
	lawClass: PlayerContractLawClass
): { max: number; min: number } => ({
	max: lawClass === "amount" ? DAILY_CONTRACT_LIMITS.goalMax : COUNT_GOAL_MAX,
	min: 1,
});

/** How often a contract drops next to the others in the pool. */
export const DAILY_FREQUENCIES = ["rare", "normal", "often"] as const;
export type DailyFrequency = (typeof DAILY_FREQUENCIES)[number];

/** Chance of a drop next to a normal contract (`Quest.dropWeight`). */
export const DAILY_DROP_WEIGHT: Record<DailyFrequency, number> = {
	normal: 1,
	often: 3,
	rare: 0.25,
};

export function dailyFrequency(
	weight: number | null | undefined
): DailyFrequency {
	const w = weight ?? 1;
	if (w < 1) {
		return "rare";
	}
	return w > 1 ? "often" : "normal";
}
