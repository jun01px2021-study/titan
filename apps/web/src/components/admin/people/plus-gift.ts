// How long a Titan+ from staff lasts (#1702): the choices of the dialog, what
// they send and where they end. Pure (bun-tested in plus-gift.test.ts).
import type { PlusGiftInput } from "@hype/contracts/staff-people";

const DAY_MS = 86_400_000;

export const GIFT_CHOICES = [
	{ label: "7 days", value: "7" },
	{ label: "30 days", value: "30" },
	{ label: "Until a date", value: "until" },
	{ label: "For life", value: "lifetime" },
] as const;

export type GiftChoice = (typeof GIFT_CHOICES)[number]["value"];

/** The body the server takes; null while the date is not complete. */
export function giftOf(
	choice: GiftChoice,
	untilIso: string | null
): PlusGiftInput | null {
	switch (choice) {
		case "7":
			return { days: 7, kind: "days" };
		case "30":
			return { days: 30, kind: "days" };
		case "lifetime":
			return { kind: "lifetime" };
		default:
			return untilIso ? { kind: "until", until: untilIso } : null;
	}
}

/** Where Titan+ ends: days go on top of the time that is left. */
export function giftEnd(
	gift: PlusGiftInput,
	currentEnd: string | null,
	now: number = Date.now()
): Date | "never" {
	if (gift.kind === "lifetime") {
		return "never";
	}
	if (gift.kind === "until") {
		return new Date(gift.until);
	}
	const from = Math.max(now, currentEnd ? Date.parse(currentEnd) : 0);
	return new Date(from + gift.days * DAY_MS);
}

/** Why the typed date cannot be used, or null. */
export function untilProblem(
	untilIso: string | null,
	currentEnd: string | null,
	now: number = Date.now()
): string | null {
	if (!untilIso) {
		return "Enter a full date and time.";
	}
	const until = Date.parse(untilIso);
	if (until <= now) {
		return "The date must be in the future.";
	}
	return currentEnd && until <= Date.parse(currentEnd)
		? "Titan+ already runs longer than that. Pick a later date."
		: null;
}
