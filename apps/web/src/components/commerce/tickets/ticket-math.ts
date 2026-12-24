const DAY_MS = 86_400_000;

/** How far a balance is on its way to the next redemption. */
export function ticketProgress(balance: number, cost: number) {
	const redemptions = Math.floor(balance / cost);
	return {
		/** Tickets missing for one more redemption than the balance covers. */
		missing: cost - (balance % cost),
		/** The bar: full as soon as one redemption is covered. */
		percent: redemptions > 0 ? 100 : Math.floor((balance / cost) * 100),
		redemptions,
	};
}

/** The day Titan+ ends (ISO), or null when it is not on now. */
export function activeUntil(
	plusUntil: string | null,
	now = Date.now()
): string | null {
	return plusUntil && Date.parse(plusUntil) > now ? plusUntil : null;
}

/**
 * When Titan+ ends after a redemption: the days go on top of the time that is
 * left, as the server adds them (extendPlus).
 */
export function endAfterRedeem(
	plusUntil: string | null,
	days: number,
	now = Date.now()
): string {
	const active = activeUntil(plusUntil, now);
	const from = active ? Date.parse(active) : now;
	return new Date(from + days * DAY_MS).toISOString();
}
