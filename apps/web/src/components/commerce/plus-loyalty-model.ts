/**
 * Titan+ loyalty: the longer someone has had Titan+, the higher their crest.
 * Pure data and maths, no React.
 *
 * Tenure is "months with Titan+": time actually spent subscribed, added up
 * across every stretch (card, keys, gifts, coupons). A lapse pauses it, it
 * never resets it. Prepaid time still to come and the free trial do not count.
 * A month is a Titan+ month (31 days). The server works it out
 * (apps/server/src/services/commerce/plus-loyalty.ts) and sends it in the Plus
 * status; the site only receives the number. A tier is a crest on the ladder
 * of the Plus page and on the profile (#534), nothing more: no reward is
 * granted for reaching one. The tiers are in @hype/contracts/plus-tiers.
 */

import {
	PLUS_TIERS,
	type PlusTier,
	plusTierFor,
} from "@hype/contracts/plus-tiers";

const whole = (months: number): number =>
	Number.isFinite(months) && months > 0 ? Math.floor(months) : 0;

export interface PlusLoyalty {
	months: number;
	/** Months still needed for `next` (0 at the top). */
	monthsToNext: number;
	next: PlusTier | null;
	/** 0 to 1 through the current step (1 at the top). */
	stepProgress: number;
	tier: PlusTier | null;
}

export function plusLoyalty(months: number): PlusLoyalty {
	const m = whole(months);
	const tier = plusTierFor(m);
	const next = PLUS_TIERS.find((t) => t.months > m) ?? null;
	if (!next) {
		return { monthsToNext: 0, months: m, next, stepProgress: 1, tier };
	}
	const from = tier?.months ?? 0;
	return {
		monthsToNext: next.months - m,
		months: m,
		next,
		stepProgress: (m - from) / (next.months - from),
		tier,
	};
}

/** "1 month", "11 months", "1 year", "2 years 3 months". */
export function formatTenure(months: number): string {
	const m = whole(months);
	const years = Math.floor(m / 12);
	const rest = m % 12;
	const mo = (n: number) => `${n} month${n === 1 ? "" : "s"}`;
	if (years === 0) {
		return mo(rest);
	}
	const y = `${years} year${years === 1 ? "" : "s"}`;
	return rest ? `${y} ${mo(rest)}` : y;
}

/** Short tick label for the ladder: "1 mo", "6 mo", "1 yr", "5 yr". */
export const milestoneLabel = (months: number): string =>
	months < 12 ? `${months} mo` : `${months / 12} yr`;
