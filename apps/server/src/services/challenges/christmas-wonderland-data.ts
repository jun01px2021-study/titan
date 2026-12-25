// Christmas Wonderland's five challenges (titantf/titan#2000). They counted in
// a mode no server runs, so #1747 put them on hold. Now they count on the
// Christmas and winter maps our servers have, in any mode.
import { WINTER_MAPS } from "@hype/contracts/law-notes";
import type { LawFilter } from "@hype/game-contract";

export const CHRISTMAS_SET = "6b17c423c0fdef37b635a71e";
export const CHRISTMAS_SET_WORDS =
	"Play on Christmas and winter maps, in any mode.";
/** Read after the step's name: "Win Rounds on Christmas and winter maps". */
export const CHRISTMAS_STEP_WORDS = "on Christmas and winter maps";

const maps: LawFilter["maps"] = {
	any: WINTER_MAPS.map((pattern) => ({
		caseSensitive: false,
		match: "contains",
		pattern,
	})),
};
const enemies: LawFilter = {
	maps,
	self: { state: "alive" },
	target: { kind: "human", sameTeam: false, self: false },
	v: 1,
};

/** The new rule of each step, by its id. Goals and rewards stay. */
export const CHRISTMAS_STEPS: Readonly<Record<string, LawFilter>> = {
	"6b17f60ac0fdef37b6a6e7a4": enemies, // Eliminate Enemies
	"6b17f60bc0fdef37b6a6e7a5": { maps, v: 1 }, // Win Rounds
	"6b17f60bc0fdef37b6a6e7a6": { maps, v: 1 }, // Play
	"6b17f60bc0fdef37b6a6e7a7": enemies, // Absorb Damage
	// Heal Teammates: its old rule asked for a patient on the other team.
	"6b17f60bc0fdef37b6a6e7a8": {
		maps,
		self: { state: "alive" },
		target: { sameTeam: true, self: false },
		v: 1,
	},
};

export const isChristmasStep = (id: string): boolean => id in CHRISTMAS_STEPS;
