// The level people see (#675). `Profile.score` is lifetime XP and never drops:
// leaderboards, guild totals and every unlock keep reading it. A rebirth only
// moves the start of the shown level, so every level on a name, a card or a
// board goes through here and nowhere else.
import { calculateLevel, levelProgress } from "./level";

/** The two profile fields a shown level needs. */
export interface ShownLevelSource {
	rebirth?: { count?: number; spentXp?: number } | null;
	score?: number | null;
}

/** Mongo projection of `ShownLevelSource`. */
export const SHOWN_LEVEL_FIELDS = {
	"rebirth.count": 1,
	"rebirth.spentXp": 1,
	score: 1,
} as const;

/** `rebirths` only for players who have one: for the badge window and medals, no name shows it (#1916). */
export interface LevelTag {
	level: number;
	rebirths?: number;
}

/** XP since the last rebirth (all of it without one). */
export const shownXp = (p: ShownLevelSource | null | undefined): number =>
	Math.max(0, (p?.score ?? 0) - (p?.rebirth?.spentXp ?? 0));

/** Level since the last rebirth, and 0..1 progress inside it. */
export const shownLevel = (p: ShownLevelSource | null | undefined) =>
	levelProgress(shownXp(p));

/** The rebirth count as DTOs carry it: absent without a rebirth. */
export function rebirthsOf(p: ShownLevelSource | null | undefined): {
	rebirths?: number;
} {
	const count = p?.rebirth?.count ?? 0;
	return count > 0 ? { rebirths: count } : {};
}

/** Level and rebirth count of a name, a card or a row. */
export const levelTag = (p: ShownLevelSource | null | undefined): LevelTag => ({
	level: shownLevel(p).level,
	...rebirthsOf(p),
});

/**
 * A level tag plus the level of all XP ever earned, for profile stats:
 * ranks and unlocks go by `lifetimeLevel`, never by the shown `level`.
 */
export interface CareerLevel extends LevelTag {
	lifetimeLevel: number;
}

export const careerLevel = (
	p: ShownLevelSource | null | undefined
): CareerLevel => ({
	...levelTag(p),
	lifetimeLevel: calculateLevel(p?.score ?? 0),
});
