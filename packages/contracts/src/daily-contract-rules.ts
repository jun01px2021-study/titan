/**
 * The rules of a daily contract that staff make on the website (#1699),
 * without zod so the editor can read them: the limits of every number, how
 * often one drops, its rarity, and the goal range. The server checks all of it
 * again.
 */
import type { ItemQuality } from "./items";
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

/**
 * Who fills a daily contract (`Quest.scope`, #196): each player their own, or
 * everyone on a server, on a team or in a party together.
 */
export const DAILY_SCOPES = ["player", "server", "team", "party"] as const;
export type DailyScope = (typeof DAILY_SCOPES)[number];

export const DAILY_SCOPE_LABELS: Record<DailyScope, string> = {
	party: "Party",
	player: "Each player",
	server: "Server",
	team: "Team",
};

export const dailyScope = (scope: string | null | undefined): DailyScope =>
	DAILY_SCOPES.find((known) => known === scope) ?? "player";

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

/**
 * The rarity of a daily contract (`Quest.rarity`, #193), lowest first, with the
 * names and colours of item rarities. Most have none. One with a rarity has it
 * in place of Normal or Hard.
 */
export const DAILY_RARITIES = [
	"Uncommon",
	"Rare",
	"Epic",
	"Legendary",
] as const satisfies readonly ItemQuality[];
export type DailyRarity = (typeof DAILY_RARITIES)[number];

/**
 * `dropWeight`: its chance of a drop next to the same contract without a
 * rarity, on top of `DAILY_DROP_WEIGHT`. `rewardFactor`: how many times the
 * reward it pays, a Normal one's or its own `pay`, rounded up.
 */
export const DAILY_RARITY_RULES: Record<
	DailyRarity,
	{ dropWeight: number; rewardFactor: number }
> = {
	Epic: { dropWeight: 0.1, rewardFactor: 2 },
	Legendary: { dropWeight: 0.04, rewardFactor: 2.5 },
	Rare: { dropWeight: 0.25, rewardFactor: 1.5 },
	Uncommon: { dropWeight: 0.5, rewardFactor: 1.25 },
};

/** A stored rarity; null for none, and for a name nobody knows. */
export const dailyRarity = (
	rarity: string | null | undefined
): DailyRarity | null =>
	DAILY_RARITIES.find((known) => known === rarity) ?? null;
