// Words and choices of trade bans in the staff console (#1695). React-free,
// unit-tested in trade-ban-format.test.ts.
import {
	TRADE_BAN_LIMITS,
	type TradeBanView,
} from "@hype/contracts/trade-bans";

import type { Tone } from "@/components/admin/kit/status-pill";

/** Lengths staff pick from; the value is days, "custom" asks for a number. */
export const TRADE_BAN_LENGTHS = [
	{ label: "1 day", value: "1" },
	{ label: "3 days", value: "3" },
	{ label: "7 days", value: "7" },
	{ label: "30 days", value: "30" },
	{ label: "90 days", value: "90" },
	{ label: "1 year", value: "365" },
	{ label: "No end date", value: "forever" },
	{ label: "Other number of days", value: "custom" },
] as const;
export type TradeBanLength = (typeof TRADE_BAN_LENGTHS)[number]["value"];

const WHOLE = /^\d{1,4}$/;

/**
 * Days of the picked length: null is a ban without an end, undefined a custom
 * number that is missing or out of range.
 */
export function tradeBanDays(
	length: TradeBanLength,
	custom: string
): number | null | undefined {
	if (length === "forever") {
		return null;
	}
	if (length !== "custom") {
		return Number(length);
	}
	const text = custom.trim();
	const days = WHOLE.test(text) ? Number(text) : 0;
	return days >= 1 && days <= TRADE_BAN_LIMITS.maxDays ? days : undefined;
}

/** How one trade ban stands. */
export function tradeBanState(
	ban: Pick<TradeBanView, "active" | "appeal" | "liftedAt">
): { label: string; tone: Tone } {
	if (ban.liftedAt) {
		return { label: "Lifted", tone: "neutral" };
	}
	if (!ban.active) {
		return { label: "Ended", tone: "neutral" };
	}
	return ban.appeal?.status === "open"
		? { label: "Appeal to answer", tone: "wait" }
		: { label: "In force", tone: "bad" };
}
