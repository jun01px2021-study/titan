// Rules and pay of the in-game Towers game (its events are in casino.ts).

/** Towers costs 15 Lucky Coins per attempt and nothing else (#1770). */
export const TOWERS_LUCKY_COINS = 15;

export const TOWERS_DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type TowersDifficulty = (typeof TOWERS_DIFFICULTIES)[number];

/**
 * Towers ladder rules (legacy titan/casino/{variable,tower}.sp). `multipliers`
 * and `rows` are for a run with a credit stake (before #1770):
 * - `columns`: staircases per row; `bombs`: bombs per row (easy 3/1, medium
 *   2/1, hard 3/2 — on hard only one staircase is safe);
 * - `multipliers`: payout multiplier in tenths after clearing row i+1
 *   (stake × multiplier; 0 rows cleared = ×1.0);
 * - `rows`: total rows by stake — the first `[maxStakeCents, rows]` whose
 *   bound is ≥ the stake.
 */
export const TOWERS_RULES: Readonly<
	Record<
		TowersDifficulty,
		{
			bombs: number;
			columns: number;
			multipliers: readonly number[];
			rows: readonly (readonly [number, number])[];
		}
	>
> = {
	easy: {
		bombs: 1,
		columns: 3,
		multipliers: [12, 14, 16, 18, 20, 22, 24, 26, 28, 30],
		rows: [
			[1000, 10],
			[2000, 8],
			[4000, 7],
			[6000, 6],
			[8000, 5],
			[10_000, 3],
		],
	},
	hard: {
		bombs: 2,
		columns: 3,
		multipliers: [14, 18, 22, 26, 30, 34, 38, 42, 46, 50],
		rows: [
			[100, 10],
			[300, 9],
			[500, 6],
			[1000, 5],
			[2500, 4],
			[10_000, 3],
		],
	},
	medium: {
		bombs: 1,
		columns: 2,
		multipliers: [13, 16, 19, 22, 25, 28, 31, 34, 37, 40],
		rows: [
			[300, 10],
			[500, 9],
			[1000, 8],
			[2000, 7],
			[4000, 6],
			[6000, 5],
			[8000, 4],
			[10_000, 3],
		],
	},
};

/**
 * Towers for Lucky Coins (#1770): the credits (cents) a run pays after each
 * cleared row; the list length is the height of the tower. Each row pays about
 * what its risk is worth (a safe pick is 2 in 3 on easy, 1 in 2 on medium and
 * 1 in 3 on hard), so no difficulty is the better deal.
 */
export const TOWERS_PAY: Readonly<Record<TowersDifficulty, readonly number[]>> =
	{
		easy: [30, 45, 65, 95, 140, 210, 310, 460],
		hard: [60, 180, 500, 1500, 4500],
		medium: [40, 80, 150, 300, 600, 1200],
	};

/** Credits (cents) a Lucky Coins run pays after `cleared` rows (none before the first). */
export const towersCoinPay = (
	difficulty: TowersDifficulty,
	cleared: number
): number => {
	const pay = TOWERS_PAY[difficulty];
	return cleared <= 0 ? 0 : (pay[Math.min(cleared, pay.length) - 1] ?? 0);
};

/** Rows of a tower for a stake (legacy Towers_Play{Easy,Medium,Hard}). */
export function towersRows(
	difficulty: TowersDifficulty,
	stakeCents: number
): number {
	const table = TOWERS_RULES[difficulty].rows;
	for (const [bound, rows] of table) {
		if (stakeCents <= bound) {
			return rows;
		}
	}
	return table.at(-1)?.[1] ?? 3;
}

/** Multiplier in tenths after `cleared` rows (0 → 10 = ×1.0). */
export function towersMultiplier(
	difficulty: TowersDifficulty,
	cleared: number
): number {
	if (cleared <= 0) {
		return 10;
	}
	const m = TOWERS_RULES[difficulty].multipliers;
	return m[Math.min(cleared, m.length) - 1] ?? 10;
}

/** stake × multiplier (tenths), rounded to whole cents. */
export const towersPayout = (stakeCents: number, multiplierTenths: number) =>
	Math.round((stakeCents * multiplierTenths) / 10);
