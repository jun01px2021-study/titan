// The weekly community goal from the players of the last week (#1284):
//
//   players expected x share who help x points of one helper x days / 7
//
// Pure rules; what they are fed is read in ./community-goal-data.ts.
import {
	COMMUNITY_GOAL_MAX,
	type CommunityGoalNumbers,
	type PlannedCommunityGoal,
} from "@hype/contracts/community-goals";

/** The part of the players who help while no past week tells. */
export const DEFAULT_SHARE = 25;
/** The players expected stay within half and double of a normal week. */
export const PLAYERS_DOWN = 0.5;
export const PLAYERS_UP = 2;
/** A goal is never made for fewer helpers than this. */
export const MIN_HELPERS = 5;

const WEEK_DAYS = 7;

/** A finished week of any community contract. */
export interface PastWeek {
	days: number;
	/** Players with points. */
	helpers: number;
	/** Players on the servers that count; null when that is no longer kept. */
	players: number | null;
	points: number;
	week: number;
}

export interface GoalData {
	/** Days the new week runs. */
	days: number;
	/** Unique players of the 7 days before it. */
	players: number;
	/** The last weeks of every contract, for the share of a new one. */
	recent: readonly PastWeek[];
	/** The last weeks of this contract. */
	same: readonly PastWeek[];
	/** Unique players of a normal week: the average of the last weeks. */
	typicalPlayers: number;
}

const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);

/** 2,843,120 -> 3,000,000 and 1,310 -> 1,250: a number people can remember. */
export function cleanGoal(value: number): number {
	if (value < 20) {
		return Math.max(1, Math.round(value));
	}
	if (value < 100) {
		return Math.round(value / 5) * 5;
	}
	const unit = 10 ** Math.floor(Math.log10(value));
	const step = value < 2 * unit ? unit / 4 : unit / 2;
	return Math.min(COMMUNITY_GOAL_MAX, Math.round(value / step) * step);
}

/** The part of the players who helped, in percent; null when nothing tells. */
function shareOf(weeks: readonly PastWeek[]): number | null {
	const known = weeks.filter((w) => w.players && w.helpers > 0);
	const players = sum(known.map((w) => w.players ?? 0));
	if (players === 0) {
		return null;
	}
	const percent = (sum(known.map((w) => w.helpers)) / players) * 100;
	return Math.min(100, Math.round(percent * 10) / 10);
}

function pickShare(
	data: GoalData,
	staffShare: number | null
): Pick<CommunityGoalNumbers, "sharePercent" | "shareSource"> {
	if (staffShare !== null) {
		return { sharePercent: staffShare, shareSource: "staff" };
	}
	const measured = shareOf(data.same) ?? shareOf(data.recent);
	return measured === null
		? { sharePercent: DEFAULT_SHARE, shareSource: "default" }
		: { sharePercent: measured, shareSource: "measured" };
}

function limitOf(raw: number, used: number): CommunityGoalNumbers["limited"] {
	if (used === raw) {
		return null;
	}
	return used > raw ? "up" : "down";
}

/** The formula; null without players or without a past week of the contract. */
export function goalNumbers(
	data: GoalData,
	staffShare: number | null = null
): CommunityGoalNumbers | null {
	const same = data.same.filter(
		(w) => w.helpers > 0 && w.points > 0 && w.days > 0
	);
	if (same.length === 0 || data.typicalPlayers <= 0) {
		return null;
	}
	// A week that was cut short counts for the days it had.
	const helperWeeks = sum(same.map((w) => (w.helpers * w.days) / WEEK_DAYS));
	const pointsPerHelper = sum(same.map((w) => w.points)) / helperWeeks;
	const players = Math.max(
		1,
		Math.round(
			Math.min(
				data.typicalPlayers * PLAYERS_UP,
				Math.max(data.typicalPlayers * PLAYERS_DOWN, data.players)
			)
		)
	);
	const share = pickShare(data, staffShare);
	const expected = (players * share.sharePercent) / 100;
	const helpers = Math.max(MIN_HELPERS, expected);
	return {
		...share,
		goal: cleanGoal((helpers * pointsPerHelper * data.days) / WEEK_DAYS),
		limited: limitOf((data.players * share.sharePercent) / 100, helpers),
		players,
		playersSeen: data.players,
		pointsPerHelper: Math.round(pointsPerHelper * 100) / 100,
		weeks: same.map((w) => w.week),
	};
}

/** The goal of a contract: staff's fixed one, the formula's, else its own. */
export function planGoal(
	contract: {
		fixedGoal?: number | null;
		points: number;
		sharePercent?: number | null;
	},
	data: GoalData
): PlannedCommunityGoal {
	const numbers = goalNumbers(data, contract.sharePercent ?? null);
	if (contract.fixedGoal) {
		return { goal: contract.fixedGoal, numbers, source: "fixed" };
	}
	return numbers
		? { goal: numbers.goal, numbers, source: "formula" }
		: { goal: contract.points, numbers: null, source: "pool" };
}

/* ------------------------------- the name -------------------------------- */

/** "3M", "3,000,000", "3000000", "1.5 M". */
const NUMBER_RE = /\d+(?:,\d{3})*(?:\.\d+)?(?:\s?[kmb]\b)?/gi;
const SHORT_RE = /[kmb]$/i;
const UNITS = [
	["B", 1_000_000_000],
	["M", 1_000_000],
	["K", 1000],
] as const;

function numberIn(text: string): number {
	const unit = UNITS.find(([letter]) => text.toUpperCase().endsWith(letter));
	const digits = Number.parseFloat(text.replaceAll(",", ""));
	return Math.round(digits * (unit?.[1] ?? 1));
}

/** 2,500,000 -> 2.5M; a number that is not that round stays in full. */
function shortNumber(value: number): string {
	const unit = UNITS.find(([, size]) => value >= size);
	const short = unit ? Number((value / unit[1]).toFixed(2)) : value;
	return unit && Math.round(short * unit[1]) === value
		? `${short}${unit[0]}`
		: value.toLocaleString("en-US");
}

/**
 * The name of a community contract with the week's goal in it: the names carry
 * the contract's own number ("Heal 3M health"), which is not the goal any more.
 */
export function goalName(name: string, points: number, goal: number): string {
	if (points === goal) {
		return name;
	}
	return name.replace(NUMBER_RE, (text) => {
		if (numberIn(text) !== points) {
			return text;
		}
		return SHORT_RE.test(text)
			? shortNumber(goal)
			: goal.toLocaleString("en-US");
	});
}

/** The name of a week's contract with its goal in it, as people see it. */
export const weekName = (
	contract: { name: string; points: number } | null | undefined,
	goal: number
): string =>
	contract ? goalName(contract.name, contract.points, goal) : "Community goal";
