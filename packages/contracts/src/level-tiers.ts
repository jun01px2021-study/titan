/**
 * Career level tiers (#134): what one level costs from level 25 on. The first
 * 25 levels cost 1,000 XP each; from level 10,000 a level costs more, in five
 * steps. The API and the website read this table. The game mirrors it in
 * include/titan/level-curve.inc (checked by level-tiers.test.ts). Import free,
 * so a client component can use it.
 */
export interface LevelTier {
	/** The first level of the tier. */
	level: number;
	/** XP that each level of the tier takes. */
	perLevel: number;
	/** Total XP where the tier starts. */
	xp: number;
}

/** Lowest tier first. `xp` is the end of the tier before it. */
export const LEVEL_TIERS: readonly [LevelTier, ...LevelTier[]] = [
	{ level: 25, perLevel: 20_000, xp: 25_000 },
	{ level: 10_000, perLevel: 40_000, xp: 199_525_000 },
	{ level: 12_500, perLevel: 60_000, xp: 299_525_000 },
	{ level: 15_000, perLevel: 80_000, xp: 449_525_000 },
	{ level: 17_500, perLevel: 100_000, xp: 649_525_000 },
	{ level: 20_000, perLevel: 200_000, xp: 899_525_000 },
];

/** The tier of a total of `xp` (from 25,000 XP on; less gives the first tier). */
export const tierOfXp = (xp: number): LevelTier =>
	LEVEL_TIERS.findLast((tier) => xp >= tier.xp) ?? LEVEL_TIERS[0];

/** The tier of `level` (from level 25 on; less gives the first tier). */
export const tierOfLevel = (level: number): LevelTier =>
	LEVEL_TIERS.findLast((tier) => level >= tier.level) ?? LEVEL_TIERS[0];
