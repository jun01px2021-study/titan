/** The card's number without zod, for client bundles (`./member-card` re-exports it). */

/** `7` → `"007"`: at least three digits, never cut. */
export const padMemberNumber = (number: number): string =>
	String(number).padStart(3, "0");
