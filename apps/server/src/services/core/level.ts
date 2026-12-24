import {
	LEVEL_TIERS,
	tierOfLevel,
	tierOfXp,
} from "@hype/contracts/level-tiers";

/**
 * Legacy level curve (inc/functions.php `CalculateLevel`): one level per
 * 1 000 XP up to 25 000 XP (minimum level 1), then one per 20 000. From level
 * 10 000 a level takes more (#134, `LEVEL_TIERS`).
 */
export const LEVEL_CURVE = {
	linearPerLevel: 1000,
	linearUntil: 25_000,
	perLevelAfter: LEVEL_TIERS[0].perLevel,
} as const;

/**
 * XP ≤ 25,000 → floor(XP / 1000) (minimum 1); otherwise the tier's first level
 * plus one for every full `perLevel` XP past its start.
 */
export function calculateLevel(score: number): number {
	const xp = Math.max(0, Math.floor(score || 0));
	const { linearPerLevel, linearUntil } = LEVEL_CURVE;
	if (xp <= linearUntil) {
		return Math.max(1, Math.floor(xp / linearPerLevel));
	}
	const tier = tierOfXp(xp);
	return tier.level + Math.floor((xp - tier.xp) / tier.perLevel);
}

/**
 * The level of all players' XP together (statistics page). No player: it stays
 * on the flat 20 000 XP a level, so the steeper tiers do not lower it.
 */
export function communityLevel(score: number): number {
	const { linearUntil, perLevelAfter } = LEVEL_CURVE;
	return score <= linearUntil
		? calculateLevel(score)
		: LEVEL_TIERS[0].level + Math.floor((score - linearUntil) / perLevelAfter);
}

/** XP where `level` starts: `calculateLevel(xpForLevel(n)) === n`. */
export function xpForLevel(level: number): number {
	const { linearPerLevel, linearUntil } = LEVEL_CURVE;
	const whole = Math.max(1, Math.floor(level));
	if (whole <= linearUntil / linearPerLevel) {
		return whole <= 1 ? 0 : whole * linearPerLevel;
	}
	const tier = tierOfLevel(whole);
	return tier.xp + (whole - tier.level) * tier.perLevel;
}

/**
 * The level, the XP earned inside it and the XP the whole level takes. Level 1
 * spans 0–1 999 XP because the curve's minimum level is 1, and level 25 spans
 * 20 000 from exactly 25 000 XP on. A tier's first level has the tier's span.
 */
export function levelXp(score: number): {
	into: number;
	level: number;
	span: number;
} {
	const xp = Math.max(0, Math.floor(score || 0));
	const level = calculateLevel(xp);
	const { linearPerLevel, linearUntil } = LEVEL_CURVE;
	let span = tierOfXp(xp).perLevel;
	if (xp < linearUntil) {
		span = level <= 1 ? 2 * linearPerLevel : linearPerLevel;
	}
	return { into: xp - xpForLevel(level), level, span };
}

/** Level and 0..1 progress inside it (rounded to 4 dp). */
export function levelProgress(score: number): {
	level: number;
	progress: number;
} {
	const { into, level, span } = levelXp(score);
	return { level, progress: Math.round((into / span) * 10_000) / 10_000 };
}
