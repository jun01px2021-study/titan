// The numbers of /admin/retention (titantf/titan#2091). Pure (bun-tested in
// totals.test.ts).
import {
	type PlayerReturnCounts,
	type PlayerReturnDay,
	type PlayerSegment,
	SMALL_GROUP,
} from "@hype/contracts/player-return";

export const STEPS = [
	"connected",
	"gotIn",
	"played10",
	"back1",
	"back3",
	"back7",
] as const satisfies readonly (keyof PlayerReturnCounts)[];
export type Step = (typeof STEPS)[number];

export const STEP_LABELS: Record<Step, string> = {
	back1: "Back within 1 day",
	back3: "Back within 3 days",
	back7: "Back within 7 days",
	connected: "Connected",
	gotIn: "Got in",
	played10: "Played 10 minutes",
};

export const SEGMENT_LABELS: Record<PlayerSegment, string> = {
	new: "New players",
	returning: "Returning players",
};

/** `part` of `whole` players. */
export interface Share {
	/** The number can still rise. */
	open: boolean;
	part: number;
	/** Null for the step the others are measured against. */
	whole: number | null;
}

/** "38%"; null for a group too small for a percent. */
export const percentOf = ({ part, whole }: Share): string | null =>
	whole === null || whole < SMALL_GROUP
		? null
		: `${Math.round((part / whole) * 100)}%`;

/** One step of one day: back is measured against the players who got in. */
export function dayShare(
	day: PlayerReturnDay,
	segment: PlayerSegment,
	step: Step
): Share {
	const counts = day.players[segment];
	const part = counts[step];
	if (step === "connected") {
		return { open: false, part, whole: null };
	}
	if (step === "gotIn" || step === "played10") {
		return { open: false, part, whole: counts.connected };
	}
	return { open: !day.complete[step], part, whole: counts.gotIn };
}

export interface StepTotal extends Share {
	/** The days behind the number. */
	days: number;
	step: Step;
}

/**
 * Every step over the whole period. Back within 7 days only takes the days
 * whose 7 days are over, so a new day does not pull the percent down.
 */
export const periodTotals = (
	days: readonly PlayerReturnDay[],
	segment: PlayerSegment
): StepTotal[] =>
	STEPS.map((step) => {
		const shares = days
			.map((day) => dayShare(day, segment, step))
			.filter(({ open }) => !open);
		return {
			days: shares.length,
			open: false,
			part: shares.reduce((sum, { part }) => sum + part, 0),
			step,
			whole:
				step === "connected"
					? null
					: shares.reduce((sum, { whole }) => sum + (whole ?? 0), 0),
		};
	});

/** 95 as "1 min 35 s". */
export function secondsText(seconds: number): string {
	const minutes = Math.floor(seconds / 60);
	const rest = seconds % 60;
	if (minutes === 0) {
		return `${rest} s`;
	}
	return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} s`;
}
