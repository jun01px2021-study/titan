// What the Black vs White pages say about an event (#380).
import type { TugEventView } from "@hype/contracts/tug-of-war";
import {
	TUG_SIDE_NAMES,
	type TugSide,
	tugLeader,
} from "@hype/contracts/tug-of-war-rules";

import { formatNumberFull } from "@/lib/format";

export const scoresOf = (
	teams: TugEventView["teams"]
): Record<TugSide, number> => ({
	black: teams.black.score,
	white: teams.white.score,
});

/** Who is in front, or how it ended. */
export function standing(
	event: Pick<TugEventView, "phase" | "teams" | "winner">
): string {
	if (event.phase === "ended") {
		if (!event.winner) {
			return "Nobody pulled the rope.";
		}
		return event.winner === "draw"
			? "A draw: both sides win."
			: `${TUG_SIDE_NAMES[event.winner]} won.`;
	}
	const scores = scoresOf(event.teams);
	const leader = tugLeader(scores);
	if (!leader) {
		return "Both sides are level.";
	}
	const lead = Math.abs(scores.black - scores.white);
	return `${TUG_SIDE_NAMES[leader]} leads by ${formatNumberFull(lead)} XP a player.`;
}
