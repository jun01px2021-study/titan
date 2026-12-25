import type { ArcadeOverview } from "@hype/contracts/arcade-overview";

import { calmer } from "@/lib/calm-poll";

/** How often the cards on the arcade page read their status. */
const BASE_MS = 20_000;
/** While something is being drawn, or a countdown has just ended. */
const SOON_MS = 4000;
/** The server needs a moment to start the next round. */
const AFTER_MS = 1500;
/** A countdown that ended longer ago is not waited for any more. */
const LATE_MS = 60_000;

/** Every moment at which a card's countdown ends. */
const deadlines = ({
	bingo,
	climb,
	crash,
	daily,
	fortune,
	giveaways,
	jackpot,
	lottery,
	roulette,
	sleigh,
}: ArcadeOverview) => [
	bingo?.startsAt,
	climb?.nextAt,
	crash?.startsAt,
	daily?.nextResetAt,
	fortune?.me?.bonusAt,
	fortune?.me?.nextSpinAt,
	giveaways?.nextEndsAt,
	jackpot?.drawAt,
	lottery?.drawAt,
	roulette?.spinsAt,
	sleigh?.closesAt,
];

/**
 * When the page reads the status again: every 20 seconds, or right after the
 * next countdown ends, so a card moves on to the next round by itself. Low
 * performance mode slows the 20 seconds only, never the end of a countdown.
 */
export function overviewPoll(
	overview: ArcadeOverview | undefined,
	now: number
): number {
	const often = calmer(BASE_MS);
	if (!overview) {
		return often;
	}
	let wait = overview.bingo?.phase === "draw" ? SOON_MS : often;
	for (const at of deadlines(overview)) {
		const left = at ? Date.parse(at) - now : Number.NaN;
		if (left > 0) {
			wait = Math.min(wait, left + AFTER_MS);
		} else if (left > -LATE_MS) {
			wait = Math.min(wait, SOON_MS);
		}
	}
	return wait;
}
