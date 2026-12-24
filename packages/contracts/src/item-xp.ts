// How a copy of an item gains levels while it is equipped (#300). `level` is
// what the copy shows, `levelXp` the XP it has inside that level. A copy keeps
// the level it rolled and climbs from there. What earns the XP is in
// ./item-xp-rules.
import { ITEM_LEVEL_MAX } from "./item-level";

/** No copy goes above this level. */
export const ITEM_MAX_LEVEL = ITEM_LEVEL_MAX;

/** Level 1 to 2 takes this much XP: half an hour of play. */
const FIRST_LEVEL_XP = 1800;

/** Every level after that takes this much more than the one before. */
const LEVEL_STEP_XP = 150;

export interface ItemProgress {
	level: number;
	/** Progress inside the level; stored on the copy as `levelXp`. */
	xp: number;
}

const whole = (n: number): number =>
	Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;

/** XP from `level` to `level + 1`; 0 at the highest level. */
export const itemXpForLevel = (level: number): number => {
	const at = Math.max(1, whole(level));
	return at >= ITEM_MAX_LEVEL ? 0 : FIRST_LEVEL_XP + LEVEL_STEP_XP * (at - 1);
};

/** Adds XP. Stops at ITEM_MAX_LEVEL and never lowers a level. */
export const addItemXp = (from: ItemProgress, gain: number): ItemProgress => {
	if (from.level >= ITEM_MAX_LEVEL) {
		return { level: from.level, xp: 0 };
	}
	let level = Math.max(1, whole(from.level));
	let xp = whole(from.xp) + whole(gain);
	while (level < ITEM_MAX_LEVEL && xp >= itemXpForLevel(level)) {
		xp -= itemXpForLevel(level);
		level += 1;
	}
	return { level, xp: level >= ITEM_MAX_LEVEL ? 0 : xp };
};
