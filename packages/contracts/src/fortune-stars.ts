/**
 * Fort Fortune: stars, as pure functions. A player's stars are the landmark
 * stages they ever built, five for each map they finished, and the stars they
 * earned another way: an attack that landed and the daily goal. They only rank players: a star buys nothing and pays nothing.
 *
 * Every number is in ./fortune-catalog. Zod free: client bundles import it.
 */
import type { FortuneState } from "./fortune";
import type { FortuneBoardCore, FortuneLandmarkCore } from "./fortune-board";
import { FORTUNE_LANDMARKS_PER_MAP, FORTUNE_RULES } from "./fortune-catalog";
import { utcDay } from "./utc-day";

/** What of a board its stars are read from. */
export interface FortuneStarred {
	landmarks: readonly Pick<FortuneLandmarkCore, "best" | "stage">[];
	mapIndex: number;
	mapsDone: number;
	/** Missing on a board from before there was more to earn than stages. */
	starsEarned?: number;
}

/**
 * The one total of a player: every stage of the finished maps and the stars
 * for finishing them (also maps finished before those stars existed), the best
 * stage each landmark of this map ever stood at, and the stars earned besides. An
 * attack that knocks a stage down so never takes a star, and building that
 * stage again gives none.
 */
export const fortuneStars = ({
	landmarks,
	mapIndex,
	mapsDone,
	starsEarned = 0,
}: FortuneStarred): number =>
	mapIndex * FORTUNE_LANDMARKS_PER_MAP * FORTUNE_RULES.maxStage +
	mapsDone * FORTUNE_RULES.mapFinishStars +
	landmarks.reduce(
		(total, { best = 0, stage }) => total + Math.max(best, stage),
		0
	) +
	starsEarned;

/** Spins counted for the goal of the UTC day of `now`. */
const goalSpinsAt = (core: FortuneBoardCore, day: string): number =>
	core.goalDay === day ? core.goalSpins : 0;

/** Attack stars earned on the UTC day of `now`. */
const attackStarsAt = (core: FortuneBoardCore, day: string): number =>
	core.attackStarDay === day ? core.attackStarsToday : 0;

/**
 * Counts spins for the daily goal: a bet of 5 uses 5 spins and counts as 5.
 * The call that reaches the goal earns its stars, once per UTC day.
 */
export function fortuneCountSpins(
	core: FortuneBoardCore,
	spins: number,
	now: number
): FortuneBoardCore {
	const day = utcDay(new Date(now));
	const before = goalSpinsAt(core, day);
	const after = before + spins;
	const reached =
		before < FORTUNE_RULES.dailyGoalSpins &&
		after >= FORTUNE_RULES.dailyGoalSpins;
	return {
		...core,
		goalDay: day,
		goalSpins: after,
		starsEarned:
			core.starsEarned + (reached ? FORTUNE_RULES.dailyGoalStars : 0),
	};
}

/**
 * The star of an attack that landed; the board comes back as it is once the
 * day's limit is reached. The caller checks first that the attacker did not
 * already land one on the same player this UTC week.
 */
export function fortuneAttackStar(
	core: FortuneBoardCore,
	now: number
): FortuneBoardCore {
	const day = utcDay(new Date(now));
	const before = attackStarsAt(core, day);
	if (before >= FORTUNE_RULES.attackStarsPerDay) {
		return core;
	}
	return {
		...core,
		attackStarDay: day,
		attackStarsToday: before + FORTUNE_RULES.attackStars,
		starsEarned: core.starsEarned + FORTUNE_RULES.attackStars,
	};
}

/** The stars part of the state: the total, today's goal and today's attack stars. */
export function fortuneStarState(
	core: FortuneBoardCore,
	now: number
): Pick<FortuneState, "attackStars" | "goal" | "stars"> {
	const day = utcDay(new Date(now));
	const spins = Math.min(goalSpinsAt(core, day), FORTUNE_RULES.dailyGoalSpins);
	return {
		attackStars: {
			cap: FORTUNE_RULES.attackStarsPerDay,
			count: attackStarsAt(core, day),
		},
		goal: {
			done: spins >= FORTUNE_RULES.dailyGoalSpins,
			spins,
			stars: FORTUNE_RULES.dailyGoalStars,
			target: FORTUNE_RULES.dailyGoalSpins,
		},
		stars: fortuneStars(core),
	};
}
