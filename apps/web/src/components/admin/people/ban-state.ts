// The state of a ban in words, for the ban history of a player and the bans
// given from a report.
import type { BanHistoryRow } from "@hype/contracts/admin";

import type { Tone } from "@/components/admin/kit/status-pill";
import { formatViewerDate } from "@/lib/utc";

/** How one ban stands now: lifted, for good, until a day, or over. */
export function banState(
	b: Pick<BanHistoryRow, "expiresAt" | "permanent" | "revokedAt">
): { label: string; tone: Tone } {
	if (b.revokedAt) {
		return {
			label: `Lifted ${formatViewerDate(b.revokedAt)}`,
			tone: "neutral",
		};
	}
	if (b.permanent) {
		return { label: "For good", tone: "bad" };
	}
	return b.expiresAt && new Date(b.expiresAt).getTime() > Date.now()
		? { label: `Until ${formatViewerDate(b.expiresAt)}`, tone: "bad" }
		: { label: "Expired", tone: "neutral" };
}
