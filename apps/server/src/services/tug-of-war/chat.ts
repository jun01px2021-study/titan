// What the game chat says about Black vs White (#380). The lines go out the
// way event lines do, so no plugin has to change.
import {
	TUG_SIDE_NAMES,
	type TugSide,
	tugLeader,
} from "@hype/contracts/tug-of-war-rules";

import { stripGameMarkup } from "../game/players-chat/util";
import { scoresOf, type Teams } from "./score";

const LINK = "{titanblue}titan.tf/black-vs-white{titanwhite}";

const nameOf = (name: string) =>
	stripGameMarkup(name, 60).replaceAll(/\/{2,}/gu, "/");

export const startLine = (name: string): string =>
	`{titanpink}${nameOf(name)}{titanwhite} has started: Black vs White. Pick your side on ${LINK}, then play for XP to pull the rope.`;

export function scoreLine(name: string, teams: Teams): string {
	const scores = scoresOf(teams);
	const leader = tugLeader(scores);
	const lead = Math.abs(scores.black - scores.white).toLocaleString("en-US");
	const text = leader
		? `${TUG_SIDE_NAMES[leader]} leads by ${lead} XP a player`
		: "Black and White are level";
	return `{titanpink}${nameOf(name)}{titanwhite}: ${text}. Pick your side on ${LINK}.`;
}

export function endLine(name: string, winner: "draw" | TugSide | null): string {
	const start = `{titanpink}${nameOf(name)}{titanwhite} is over`;
	if (!winner) {
		return `${start}. Nobody pulled the rope.`;
	}
	return winner === "draw"
		? `${start}: a draw. Everyone who pulled gets the reward contract.`
		: `${start}: ${TUG_SIDE_NAMES[winner]} wins and gets the reward contract. See ${LINK}.`;
}

export const cancelLine = (name: string): string =>
	`{titanpink}${nameOf(name)}{titanwhite} was called off by staff.`;
