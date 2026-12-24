// The numbers and the rope of Black vs White (#380). Zod free: the page and
// the server use the same sums.

export const TUG_SIDES = ["black", "white"] as const;
export type TugSide = (typeof TUG_SIDES)[number];

export const TUG_SIDE_NAMES: Record<TugSide, string> = {
	black: "Black",
	white: "White",
};

/** XP a player earns for the side before the player counts as active. */
export const TUG_ACTIVE_XP = 100;
/**
 * A side's XP is shared by at least this many players, so one early player
 * cannot pull the rope to the end alone.
 */
export const TUG_MIN_PLAYERS = 5;
/** XP counts this long after it was earned, when every write of it is done. */
export const TUG_SETTLE_SECONDS = 75;
/** How often the page asks for the score. */
export const TUG_POLL_SECONDS = 20;

export const TUG_LIMITS = {
	/** Longest event, in days. */
	eventDays: 31,
	/** Shortest event, in minutes. */
	eventMinutes: 10,
	name: { max: 60, min: 3 },
	/** The lead in XP a player that ends the event at once. */
	pullXp: { max: 1_000_000, min: 500 },
	/** How long the winners can finish the campaign contract, in days. */
	rewardDays: { max: 60, min: 1 },
} as const;

/** A side's score: the XP of its active players, per active player. */
export const tugScore = (xp: number, active: number): number =>
	Math.round(xp / Math.max(active, TUG_MIN_PLAYERS));

/** Where the rope is: -1 at Black's end, 0 in the middle, 1 at White's end. */
export const tugPosition = (
	scores: Record<TugSide, number>,
	pullXp: number
): number => Math.max(-1, Math.min(1, (scores.white - scores.black) / pullXp));

/** The side in front, or null when both have the same score. */
export function tugLeader(scores: Record<TugSide, number>): TugSide | null {
	if (scores.black === scores.white) {
		return null;
	}
	return scores.black > scores.white ? "black" : "white";
}

/** The side that has the rope at its end, or null while nobody does. */
export function tugPulled(
	scores: Record<TugSide, number>,
	pullXp: number
): TugSide | null {
	return Math.abs(scores.white - scores.black) >= pullXp
		? tugLeader(scores)
		: null;
}
