/**
 * Arcade tasks (titantf/titan#989): the Titan Law module codes that let
 * contract tasks and Campaign challenges count arcade play, and what each
 * validated play adds to them. The website counts them in the play's own
 * transaction (apps/server services/arcade/arcade-tasks.ts); no game server
 * sends them.
 *
 * Skill games only: Titan Farm harvests, finished Fort Fortune landmarks,
 * floors of The Climb and, in December, Smissmas Sleigh Run. Luck and gambling never count: no spins, raids or
 * chests, and no coinflips, jackpot, lottery or safe.
 * Each code that adds up has a daily cap (UTC day) on what plays may add, so
 * a task can't be farmed by spamming one action; a "reach" code keeps the
 * best value of one play and needs none.
 */
import type { ArcadePlayGame } from "./arcade-play";

export const ARCADE_TASK_CODES = [
	"arcade_harvest",
	"arcade_landmark",
	"arcade_climb_floor",
	"arcade_climb_reach",
	"arcade_sleigh_present",
	"arcade_sleigh_tree",
	"arcade_sleigh_score",
] as const;
export type ArcadeTaskCode = (typeof ARCADE_TASK_CODES)[number];

export interface ArcadeTaskRule {
	/** Daily cap of what plays add (UTC day); null for a "reach" code. */
	dailyMax: number | null;
	/** The law_modules description. */
	description: string;
	/** Progress is the best value of one play, not a sum. */
	reach: boolean;
}

export const ARCADE_TASK_RULES: Record<ArcadeTaskCode, ArcadeTaskRule> = {
	arcade_climb_floor: {
		dailyMax: 300,
		description: "Climb floors in The Climb",
		reach: false,
	},
	arcade_climb_reach: {
		dailyMax: null,
		description: "Reach a floor in one run of The Climb",
		reach: true,
	},
	arcade_harvest: {
		dailyMax: 30,
		description: "Harvest crops in Titan Farm",
		reach: false,
	},
	arcade_landmark: {
		dailyMax: 25,
		description: "Finish Fort Fortune landmarks",
		reach: false,
	},
	arcade_sleigh_present: {
		dailyMax: 300,
		description: "Deliver presents in Smissmas Sleigh Run",
		reach: false,
	},
	arcade_sleigh_score: {
		dailyMax: null,
		description: "Reach a score in one run of Smissmas Sleigh Run",
		reach: true,
	},
	arcade_sleigh_tree: {
		dailyMax: 10,
		description: "Reach the tree in Smissmas Sleigh Run",
		reach: false,
	},
};

export const isArcadeTaskCode = (code: string): code is ArcadeTaskCode =>
	(ARCADE_TASK_CODES as readonly string[]).includes(code);

/** One play as the task counter sees it (the server-validated play). */
export interface ArcadeTaskPlay {
	action: string;
	/** Smissmas Sleigh Run: the sleigh reached the tree. */
	finished?: boolean;
	game: ArcadePlayGame;
	/** Fort Fortune: landmarks this build finished (top stage reached). */
	landmarks?: number;
	/** Smissmas Sleigh Run: the score of the run. */
	score?: number;
	/** Floors climbed or presents delivered in the run; default 1. */
	units?: number;
}

export interface ArcadeTaskEvent {
	amount: number;
	code: ArcadeTaskCode;
}

const whole = (n: number | undefined, fallback: number) =>
	Math.max(0, Math.floor(n ?? fallback));

/** What one validated play adds to each arcade task code (none for luck games). */
export function arcadeTaskEvents(play: ArcadeTaskPlay): ArcadeTaskEvent[] {
	const out: ArcadeTaskEvent[] = [];
	const add = (code: ArcadeTaskCode, amount: number) => {
		if (amount > 0) {
			out.push({ amount, code });
		}
	};
	if (play.game === "farm" && play.action === "harvest") {
		add("arcade_harvest", 1);
	}
	if (play.game === "fortune" && play.action === "build") {
		add("arcade_landmark", whole(play.landmarks, 0));
	}
	if (play.game === "climb" && play.action === "floor") {
		const floors = whole(play.units, 1);
		add("arcade_climb_floor", floors);
		add("arcade_climb_reach", floors);
	}
	if (play.game === "sleigh" && play.action === "delivery") {
		add("arcade_sleigh_present", whole(play.units, 1));
		add("arcade_sleigh_tree", play.finished ? 1 : 0);
		add("arcade_sleigh_score", whole(play.score, 0));
	}
	return out;
}

/**
 * The part of `amount` today's cap still allows, given what plays already
 * added today (`today`). "Reach" codes are never capped.
 */
export function arcadeTaskAllowance(
	code: ArcadeTaskCode,
	amount: number,
	today: number
): number {
	const max = ARCADE_TASK_RULES[code].dailyMax;
	if (max === null) {
		return Math.max(0, amount);
	}
	return Math.max(0, Math.min(amount, max - Math.max(0, today)));
}
