// How long a new player can say who invited them (#2090). Zod free: client
// bundles import it.

/** Days from the first join on a game server, until staff set another number. */
export const REFERRAL_CLAIM_DAYS_DEFAULT = 7;

/** The most staff can set. */
export const REFERRAL_CLAIM_DAYS_MAX = 30;

/** Why a number was refused (admin form and API, one wording). */
export const REFERRAL_CLAIM_DAYS_HINT = `Use a whole number from 1 to ${REFERRAL_CLAIM_DAYS_MAX}`;

const DIGITS = /^\d{1,2}$/;

/** The typed number of days; null when empty or refused. */
export function referralClaimDaysNumber(raw: string): number | null {
	const value = raw.trim();
	const days = Number(value);
	return DIGITS.test(value) && days >= 1 && days <= REFERRAL_CLAIM_DAYS_MAX
		? days
		: null;
}
