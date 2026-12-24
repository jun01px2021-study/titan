// Battle of Titan.TF (#108): a tournament of timed rounds. Everyone who plays
// on a Titan server during the first round is entered, each round asks one
// task of everyone still in, and one winner is left. Limits, states, the
// written tie rule and the cut-off are here; the API shapes are in
// ./tournaments-schemas.

export const TOURNAMENTS_PATH = "/api/tournaments";
/** The player page. */
export const TOURNAMENT_PAGE = "/tournament";

export const TOURNAMENT_STATUSES = [
	"draft",
	"scheduled",
	"running",
	"ended",
	"cancelled",
] as const;
export type TournamentStatus = (typeof TOURNAMENT_STATUSES)[number];

/**
 * A player in a tournament. `removed`: banned, deleted or left out of the
 * seasons when a round was counted.
 */
export const TOURNAMENT_PLAYER_STATUSES = [
	"playing",
	"out",
	"winner",
	"removed",
] as const;
export type TournamentPlayerStatus =
	(typeof TOURNAMENT_PLAYER_STATUSES)[number];

export const ROUND_STATES = ["upcoming", "open", "counting", "done"] as const;
export type RoundState = (typeof ROUND_STATES)[number];

export const TOURNAMENT_LIMITS = {
	descriptionMax: 500,
	/** The most players a round can let through. */
	keepMax: 100_000,
	nameMax: 40,
	/** The last place a reward can go to. */
	placeMax: 1000,
	rewardItemsMax: 5,
	rewardTiersMax: 10,
	roundMaxHours: 14 * 24,
	roundMinHours: 1,
	roundNameMax: 24,
	roundsMax: 10,
	roundsMin: 2,
} as const;

/**
 * How long after a round its result waits, for progress the servers send
 * late. Progress made after the end of a round never counts.
 */
export const TOURNAMENT_GRACE_MS = 10 * 60_000;

export const TOURNAMENT_ERROR_CODES = {
	notFound: "TOURNAMENT_NOT_FOUND",
	/** It is over, or in a state the change does not fit. */
	notNow: "TOURNAMENT_NOT_NOW",
	overlap: "TOURNAMENT_OVERLAP",
	roundOpened: "TOURNAMENT_ROUND_OPENED",
	started: "TOURNAMENT_START_PASSED",
} as const;

/** How players of one round are put in order, in words, first rule first. */
export const TOURNAMENT_TIE_RULES = [
	"Players who finished the task come before players who did not.",
	"Of two who finished, the one who finished first is ahead.",
	"Of two who did not finish, the one with more progress is ahead.",
	"Still equal: the better place in the round before is ahead. In the first round, the one who joined the tournament first.",
	"Still equal: the older titan.tf account is ahead.",
] as const;

export interface CutInput {
	/**
	 * Players the round is counted for: everyone in it, and in the first round
	 * only those who scored (everyone online is entered there).
	 */
	eligible: number;
	/** Of them, those who finished the task. */
	finished: number;
	/** The most the round lets through. 0: everyone who finishes. */
	keep: number;
	/** The final: only first place is left. */
	last: boolean;
}

/**
 * How many players go on from a round. Staff set the cut-off for a full
 * field; in a small one it scales down, so every round still matters:
 * a cut-off never lets more than half of the round through, and at least two
 * go on when there are two, also when nobody finished.
 */
export function advanceCount({
	eligible,
	finished,
	keep,
	last,
}: CutInput): number {
	if (last) {
		return Math.min(1, eligible);
	}
	const most =
		keep === 0
			? finished
			: Math.min(finished, keep, Math.max(2, Math.ceil(eligible / 2)));
	return Math.max(most, Math.min(2, eligible));
}

/** Where a round is, by its dates and what the server has done. */
export function roundState(
	round: {
		cutAt?: Date | string | null;
		endsAt: Date | string;
		openedAt?: Date | string | null;
	},
	now: Date = new Date()
): RoundState {
	if (round.cutAt) {
		return "done";
	}
	if (!round.openedAt) {
		return "upcoming";
	}
	return new Date(round.endsAt) > now ? "open" : "counting";
}

/** "Everyone who finishes goes on", for a round of the schedule. */
export function cutWords(keep: number, last: boolean): string {
	if (last) {
		return "First place wins the tournament";
	}
	return keep === 0
		? "Everyone who finishes goes on"
		: `The first ${keep.toLocaleString("en-US")} who finish go on`;
}

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

interface RoundTimes {
	endsAt: Date;
	startsAt: Date;
}

/** What is wrong with the dates of the rounds, in one sentence, or null. */
export function scheduleProblem(rounds: readonly RoundTimes[]): string | null {
	for (const [i, round] of rounds.entries()) {
		const hours = (round.endsAt.getTime() - round.startsAt.getTime()) / HOUR_MS;
		if (!(hours >= TOURNAMENT_LIMITS.roundMinHours)) {
			return `Round ${i + 1} must last at least ${TOURNAMENT_LIMITS.roundMinHours} hour`;
		}
		if (hours > TOURNAMENT_LIMITS.roundMaxHours) {
			return `Round ${i + 1} can last at most 14 days`;
		}
		const before = rounds[i - 1];
		if (before && round.startsAt < before.endsAt) {
			return `Round ${i + 1} must start after round ${i} ends`;
		}
	}
	return null;
}

interface RewardPlaces {
	fromPlace: number;
	toPlace: number;
}

/** What is wrong with the places of the rewards, or null. */
export function rewardPlacesProblem(
	tiers: readonly RewardPlaces[]
): string | null {
	let last = 0;
	for (const { fromPlace, toPlace } of tiers) {
		if (fromPlace <= last) {
			return "Put the rewards in order, with each place in one row only";
		}
		if (toPlace < fromPlace) {
			return "The last place of a reward cannot be before its first place";
		}
		last = toPlace;
	}
	return null;
}

/** "Place #1" or "Places #2 to #10". */
export const placesWords = ({ fromPlace, toPlace }: RewardPlaces): string =>
	fromPlace === toPlace
		? `Place #${fromPlace}`
		: `Places #${fromPlace} to #${toPlace}`;

/** The six rounds of the two weeks the tournament was made for. */
const PLAN: readonly {
	days: number;
	keep: number;
	name: string;
	startDay: number;
}[] = [
	{ days: 3, keep: 0, name: "Qualifier", startDay: 0 },
	{ days: 2, keep: 0, name: "1st division", startDay: 3 },
	{ days: 2, keep: 500, name: "2nd division", startDay: 5 },
	{ days: 3, keep: 100, name: "Quarter finals", startDay: 7 },
	{ days: 2, keep: 50, name: "Semi finals", startDay: 10 },
	{ days: 2, keep: 1, name: "Final", startDay: 12 },
];

/** Midnight UTC of the first Monday after `now`. */
export function nextMonday(now: Date = new Date()): Date {
	const day = new Date(
		Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
	);
	const ahead = (8 - day.getUTCDay()) % 7 || 7;
	return new Date(day.getTime() + ahead * DAY_MS);
}

/** The two-week schedule from `start`: what a new tournament begins with. */
export const defaultRounds = (start: Date) =>
	PLAN.map(({ days, keep, name, startDay }) => {
		const startsAt = new Date(start.getTime() + startDay * DAY_MS);
		return {
			endsAt: new Date(startsAt.getTime() + days * DAY_MS),
			keep,
			name,
			startsAt,
		};
	});
