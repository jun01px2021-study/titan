// The game mode of a rotation's map group ("Dodgeball Classics" holds Dodgeball
// maps, #1977). Staff name the groups by hand, for players to vote in.
import { type GameMode, gameModeByName } from "@hype/contracts/game-modes";

/** "Freak Fortress Classics 2013/2015", "Gun Game (VScript)": the end is no mode. */
const NOT_THE_MODE = /\s*(?:\(.*\)|\bClassics\b.*)$/iu;

/** Null for a group of no mode ("Casual", "Recently Added") or without a name. */
export const modeOfGroup = (name: string | null): GameMode | null =>
	name === null ? null : gameModeByName(name.replace(NOT_THE_MODE, ""));
