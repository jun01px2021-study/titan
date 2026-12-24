// What earns XP for equipped items (#300), and the words of a copy's progress,
// the same on the website and in the game. The server counts it:
// apps/server/src/services/game/economy/item-play.ts.
import { ITEM_MAX_LEVEL, type ItemProgress, itemXpForLevel } from "./item-xp";
import { fullNumber } from "./number-format";

/** XP of one second on a team, not AFK, for every equipped item. */
export const ITEM_XP_PER_SECOND = 1;

/** XP of one player kill, for every equipped item. */
export const ITEM_XP_PER_KILL = 30;

/** "1,200 of 3,450 XP to level 13", or that there is no higher level. */
export const itemXpLine = ({ level, xp }: ItemProgress): string =>
	level >= ITEM_MAX_LEVEL
		? "Highest level reached"
		: `${fullNumber(xp)} of ${fullNumber(itemXpForLevel(level))} XP to level ${level + 1}`;
