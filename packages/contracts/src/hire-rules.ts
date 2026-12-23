// Player hire on the Idle server (#1758): limits, the money split and the
// words both sides see. No zod here, so client components can import it.

/** What an offer says: "I stand as a target" or "I need a target". */
export const HIRE_KINDS = ["target", "hirer"] as const;
export type HireKind = (typeof HIRE_KINDS)[number];

export const HIRE_KIND_TEXT: Record<HireKind, string> = {
	hirer: "I need a target",
	target: "I stand as a target",
};

export const HIRE_LIMITS = {
	/** The other player accepts within this long. */
	answerSeconds: 2 * 60,
	/** A stopped clock ends the job after this long. */
	awaySeconds: 5 * 60,
	/** Percent of what the target earned, until root changes it. */
	defaultFeePercent: 10,
	/** After a map change, a restart or a crash nobody is at fault. */
	mapSeconds: 15 * 60,
	maxFeePercent: 50,
	maxMinutes: 240,
	/** Gems for one minute. */
	maxPrice: 500,
	minMinutes: 5,
	minPrice: 1,
	noteMax: 80,
	/** A running job the game server says nothing about for this long is paused. */
	silentSeconds: 90,
} as const;

/**
 * - asked: waiting for the other player's yes; no gems moved.
 * - waiting: gems held, the clock stands still (`waitWhy` says why).
 * - running: gems held, the clock runs.
 * - done: settled. - declined / expired: never started, no gems moved.
 */
export const HIRE_STATUSES = [
	"asked",
	"waiting",
	"running",
	"done",
	"declined",
	"expired",
] as const;
export type HireStatus = (typeof HIRE_STATUSES)[number];

/** Statuses with gems held. */
export const HIRE_OPEN_STATUSES = ["waiting", "running"] as const;

/** Why the clock stands still. */
export const HIRE_WAITS = ["start", "left", "team", "away", "map"] as const;
export type HireWait = (typeof HIRE_WAITS)[number];

export const HIRE_WAIT_TEXT: Record<HireWait, string> = {
	away: "The target is not in place.",
	left: "One of you left the server.",
	map: "The map changed or the server restarted. This is nobody's fault.",
	start: "Join the Idle server on opposite teams to start.",
	team: "You two have to be on opposite teams.",
};

/** How long the clock may stand still for this reason before the job ends. */
export const hireWaitSeconds = (why: HireWait): number =>
	why === "map" ? HIRE_LIMITS.mapSeconds : HIRE_LIMITS.awaySeconds;

/** Why a job ended. */
export const HIRE_ENDS = [
	"full",
	"hirer",
	"target",
	"staff",
	"waited",
] as const;
export type HireEnd = (typeof HIRE_ENDS)[number];

export const HIRE_END_TEXT: Record<HireEnd, string> = {
	full: "The full time was worked.",
	hirer: "The hirer ended it early.",
	staff: "Staff ended it.",
	target: "The target ended it early.",
	waited: "Nobody came back in time.",
};

/** What the hirer pays in for a job. */
export const hireTotal = (minutes: number, pricePerMinute: number): number =>
	minutes * pricePerMinute;

export interface HireSplit {
	/** Kept by the site, out of what the target earned. */
	feeGems: number;
	/** What the worked minutes cost: payout and fee together. */
	grossGems: number;
	/** To the target. */
	paidGems: number;
	/** Back to the hirer, never with a fee. */
	refundedGems: number;
	/** Full minutes worked. */
	workedMinutes: number;
}

/**
 * How the held gems are shared: every full minute worked belongs to the
 * target, minus the fee (rounded down), the rest goes back to the hirer.
 * payout + fee + refund is always the amount held.
 */
export function hireSplit(job: {
	feePercent: number;
	minutes: number;
	pricePerMinute: number;
	workedSeconds: number;
}): HireSplit {
	const workedMinutes = Math.min(
		job.minutes,
		Math.max(0, Math.floor(job.workedSeconds / 60))
	);
	const grossGems = hireTotal(workedMinutes, job.pricePerMinute);
	const feeGems = Math.floor((grossGems * job.feePercent) / 100);
	return {
		feeGems,
		grossGems,
		paidGems: grossGems - feeGems,
		refundedGems: hireTotal(job.minutes, job.pricePerMinute) - grossGems,
		workedMinutes,
	};
}
