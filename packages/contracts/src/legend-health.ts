/** A legend's health without zod, for client bundles (`./legends-hunt` re-exports it). */

/** Share of the pool left, 0 to 100, to one decimal. */
export function legendHealthPercent(health: number, maxHealth: number): number {
	if (maxHealth <= 0) {
		return 0;
	}
	const share = (Math.max(0, health) / maxHealth) * 100;
	return Math.round(Math.min(100, share) * 10) / 10;
}
