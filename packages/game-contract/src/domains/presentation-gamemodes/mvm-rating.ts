// MvM mission ratings (#1483): 1 to 5 stars for the time of a finished mission,
// a grade for the credits picked up, and the bonus XP both pay. Every number of
// the rating is in MVM_RATING; the functions below only apply it. The stars
// and the grade are given by the server (`mvm.mission.complete`); the plugin
// mirrors the grade limits for its chat line per wave (titan-mvm/rating-pure.sp).

/** Credit grades, best first. The limits are TF2's own (see `gradeFrom`). */
export const MVM_CREDIT_GRADES = ["A+", "A", "B", "C", "D", "F"] as const;
export type MvmCreditGrade = (typeof MVM_CREDIT_GRADES)[number];

export const MVM_RATING = {
	/** Recorded ranked clears after which only they count, not the estimate (mvm-estimate.ts). */
	clearsNeeded: 10,
	/** XP bonus of the credit grade, a share of the mission's normal XP. */
	creditBonus: { A: 0.15, "A+": 0.25, B: 0.05, C: 0, D: 0, F: 0 },
	/** The most of a star time taken off in one day. */
	dailyStep: 0.05,
	/**
	 * The share of the credits dropped that must be picked up for each grade: the
	 * limits of TF2's own end-of-wave and victory screens
	 * (`RatingScoreUpdate`, tf_hud_mann_vs_machine_status.cpp and _victory.cpp).
	 */
	gradeFrom: { A: 0.9, "A+": 1, B: 0.8, C: 0.7, D: 0.6, F: 0 },
	/** The share of the mission's waves a player must have been in for the bonus. */
	minWaveShare: 0.5,
	/** Bonuses a player gets per UTC day, the daily limit of `missionCompleted`. */
	paidPerDay: 8,
	/** The share of recorded clears, fastest first, that gets 5, 4, 3 and 2 stars (%). */
	percentiles: [40, 60, 80, 95],
	/** XP bonus of the stars, a share of the mission's normal XP. */
	starBonus: { 1: 0, 2: 0.1, 3: 0.2, 4: 0.35, 5: 0.5 },
} as const satisfies {
	creditBonus: Record<MvmCreditGrade, number>;
	gradeFrom: Record<MvmCreditGrade, number>;
	starBonus: Record<number, number>;
	[key: string]: unknown;
};

/**
 * Missions too short for rewards (#1993): the 5-star time that the mission's own
 * robots ask for (`isShortMission`) is below `belowSec`. Test missions have 25 to
 * 75 s, the shortest real ones 180 s and more. They pay `xpShare` of the XP for
 * the mission and its rating, and no records, chests or places of the week.
 */
export const MVM_SHORT_MISSION = { belowSec: 180, xpShare: 0.1 } as const;

/**
 * When a wave or a run does not count for a player who was away (#1985): AFK for
 * more than this share of the time they were alive in the fight.
 */
export const MVM_AFK = { share: 0.5 } as const;

/** Whether a wave or a run does not count for a player. Unknown times count. */
export const isMvmAfk = ({
	afkSec = 0,
	aliveSec = 0,
}: {
	afkSec?: number;
	aliveSec?: number;
}): boolean => aliveSec > 0 && afkSec / aliveSec > MVM_AFK.share;

export type MvmStars = keyof typeof MVM_RATING.starBonus;

/** The slowest seconds that still get 5, 4, 3 and 2 stars, in that order. */
export type MvmStarTimes = [number, number, number, number];

export const perStar = (of: (index: 0 | 1 | 2 | 3) => number): MvmStarTimes => [
	of(0),
	of(1),
	of(2),
	of(3),
];

/**
 * The star times the recorded clears (seconds) ask for, or null without any:
 * the time of the last clear inside each share, fastest first. Star times are
 * whole seconds, so a part of a second is rounded up.
 */
export function clearedStarTimes(
	clears: readonly number[]
): MvmStarTimes | null {
	if (clears.length === 0) {
		return null;
	}
	const sorted = [...clears].sort((a, b) => a - b);
	return perStar((i) => {
		const inside = Math.ceil((sorted.length * MVM_RATING.percentiles[i]) / 100);
		return Math.ceil(sorted[inside - 1] ?? 0);
	});
}

/** One day's change: easier times count at once, stricter ones in small steps. */
export function stepStarTimes(
	before: MvmStarTimes,
	target: MvmStarTimes
): MvmStarTimes {
	return perStar((i) =>
		Math.max(target[i], Math.floor(before[i] * (1 - MVM_RATING.dailyStep)))
	);
}

/** The stars of a finished mission: any clear gets at least one. */
export function mvmStars(seconds: number, times: MvmStarTimes): MvmStars {
	if (seconds <= times[0]) {
		return 5;
	}
	if (seconds <= times[1]) {
		return 4;
	}
	if (seconds <= times[2]) {
		return 3;
	}
	return seconds <= times[3] ? 2 : 1;
}

/** The grade for the credits picked up, or null when the robots dropped none. */
export function mvmCreditGrade(
	acquired: number,
	dropped: number
): MvmCreditGrade | null {
	if (dropped <= 0) {
		return null;
	}
	// More than what dropped (given credits) never counts, as in TF2.
	const share = Math.max(0, Math.min(acquired, dropped)) / dropped;
	return MVM_CREDIT_GRADES.find((g) => share >= MVM_RATING.gradeFrom[g]) ?? "F";
}

/**
 * The XP bonus of a rating, a share of the mission's normal XP (0 to 0.75). A
 * mission without star times pays for the credits only.
 */
export function mvmBonusShare(
	stars: MvmStars | null,
	grade: MvmCreditGrade | null
): number {
	return (
		(stars ? MVM_RATING.starBonus[stars] : 0) +
		(grade ? MVM_RATING.creditBonus[grade] : 0)
	);
}
