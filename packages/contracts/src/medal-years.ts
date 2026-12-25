// The year count of the years medals, without zod, for client bundles
// (`@hype/contracts/medal-progress` re-exports it next to its schemas).

/** Whole years from `since` to `now` (birthday rule, UTC). */
export function yearsBetween(since: Date, now: Date): number {
	let years = now.getUTCFullYear() - since.getUTCFullYear();
	const before =
		now.getUTCMonth() < since.getUTCMonth() ||
		(now.getUTCMonth() === since.getUTCMonth() &&
			now.getUTCDate() < since.getUTCDate());
	if (before) {
		years -= 1;
	}
	return Math.max(0, years);
}
