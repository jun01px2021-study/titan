// Words and tones of a creator sponsorship, shared by the list and the page
// (/admin/sponsorships, #1363).
import type { SponsorshipStatus } from "@hype/contracts/creator-limits";

import type { Tone } from "@/components/admin/kit/status-pill";

export const STATUS_TONE: Record<SponsorshipStatus, Tone> = {
	approved: "good",
	pending: "wait",
	rejected: "bad",
};

const MONTHS = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec",
];

/** "Dec 2026" of `2026-12`. */
export function periodText(period: string): string {
	const [year, month] = period.split("-");
	return `${MONTHS[Number(month) - 1] ?? month} ${year}`;
}

/** "12,000 gems", or "Not paid" while no amount is recorded. */
export const amountText = (gems: number | null): string =>
	gems === null ? "Not paid" : `${gems.toLocaleString("en-US")} gems`;
