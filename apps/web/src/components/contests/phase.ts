// What a contest's phase says to a player (#404), and when the open page asks
// the server again. Pure, so the server and the browser can both read it.
import type { ContestPhase } from "@hype/contracts/art-contests";
import type { Contest } from "@hype/contracts/art-contests-schemas";

type ContestTimes = Pick<
	Contest,
	"phase" | "submissionsStartAt" | "votingEndsAt" | "votingStartsAt"
>;

export const PHASE_LABEL: Record<ContestPhase, string> = {
	finished: "Finished",
	submissions: "Send in your art",
	upcoming: "Opens soon",
	voting: "Voting open",
};

/** The date that matters now, with the words before it. */
export function phaseDate(contest: ContestTimes): {
	at: string;
	prefix: string;
} {
	switch (contest.phase) {
		case "upcoming":
			return { at: contest.submissionsStartAt, prefix: "Opens" };
		case "submissions":
			return { at: contest.votingStartsAt, prefix: "Voting starts" };
		case "voting":
			return { at: contest.votingEndsAt, prefix: "Voting ends" };
		default:
			return { at: contest.votingEndsAt, prefix: "Ended" };
	}
}

const SOONEST_MS = 10_000;
const LATEST_MS = 3_600_000;

/**
 * How long an open page waits before it asks for the contest again: until
 * just after the next date, so the page moves to the next phase by itself.
 * The server's clock decides the phase, so a browser that is ahead asks a few
 * times. A finished contest is left alone.
 */
export function nextPhaseCheck(
	contest: ContestTimes,
	now: number = Date.now()
): false | number {
	if (contest.phase === "finished") {
		return false;
	}
	const wait = Date.parse(phaseDate(contest).at) - now + 1000;
	return Math.min(Math.max(wait, SOONEST_MS), LATEST_MS);
}
