// What the numbers of a balance vote say (#1870), by the rules in the
// contracts: enough votes, and enough of them for it.
import {
	BALANCE_PASS_SHARE,
	BALANCE_VOTES_MIN,
	votePasses,
} from "@hype/contracts/balance/suggestions";

import { countLabel } from "@/lib/format";

/** Percent of the votes that are for it, rounded down: 59.9 does not pass. */
export const shareFor = (upvotes: number, downvotes: number): number => {
	const votes = upvotes + downvotes;
	return votes === 0 ? 0 : Math.floor((upvotes * 100) / votes);
};

/** How the vote stands, or how it ended. */
export function voteLine(
	upvotes: number,
	downvotes: number,
	closed = false
): string {
	const votes = upvotes + downvotes;
	if (closed) {
		return votes === 0
			? "Nobody voted."
			: `${countLabel(votes, "vote")}, ${shareFor(upvotes, downvotes)}% for it.`;
	}
	if (votes < BALANCE_VOTES_MIN) {
		const more = countLabel(BALANCE_VOTES_MIN - votes, "more vote");
		return `${more} needed, and ${BALANCE_PASS_SHARE}% for it.`;
	}
	return votePasses(upvotes, downvotes)
		? `Passing now with ${shareFor(upvotes, downvotes)}% for it.`
		: `Not passing now: ${shareFor(upvotes, downvotes)}% for it, ${BALANCE_PASS_SHARE}% needed.`;
}
