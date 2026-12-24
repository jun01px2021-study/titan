import type { SponsorLineState } from "@hype/contracts/sponsor-lines";

import type { Tone } from "../kit/status-pill";

/** The state of a booked sponsor line in words, on every staff page. */
export const SPONSOR_STATES: Record<
	SponsorLineState,
	{ label: string; tone: Tone }
> = {
	ended: { label: "Ended", tone: "neutral" },
	live: { label: "Showing now", tone: "good" },
	pending: { label: "Waits for approval", tone: "wait" },
	removed: { label: "Removed", tone: "bad" },
	scheduled: { label: "Approved, not started", tone: "accent" },
};
