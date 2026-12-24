// The words of taking a contract off the board: the button, the sign-in link
// for visitors and what the confirm says before anything happens.
import { formatSpan } from "@hype/contracts/contract-time";
import { formatCredits } from "@/lib/format";
import type { HubContract } from "./types";

const NOUN: Partial<Record<HubContract["kind"], string>> = {
	class: "class contract",
	job: "contract",
	side: "side contract",
};

/** Market, side and class contracts are taken from the board (campaigns start on their own). */
export const takesFromBoard = (c: HubContract): boolean =>
	NOUN[c.kind] !== undefined;

export interface TakeWords {
	button: string;
	description: string;
	signIn: string;
	title: string;
}

export function takeWords(c: HubContract): TakeWords {
	const noun = NOUN[c.kind] ?? "contract";
	const limit =
		c.timeLimitSeconds === null
			? null
			: `The time limit of ${formatSpan(c.timeLimitSeconds * 1000)} starts now.`;
	let fees: string;
	if (c.kind === "side") {
		fees =
			"Dropping it is free. It counts toward today's side contracts even if you drop it.";
	} else if (c.lateFeeCents > 0) {
		const drop = c.dropFees
			? `Dropping it costs ${formatCredits(c.dropFees.startCents, { unit: true })} at the start, less as the timer runs down, and ${formatCredits(c.dropFees.overdueCents, { unit: true })} once the time is up.`
			: "Dropping it costs credits, less as the timer runs down.";
		fees = `${drop} Finishing after the time limit costs a late fee of ${formatCredits(c.lateFeeCents, { unit: true })}.`;
	} else {
		fees = "Dropping it is free.";
	}
	return {
		button: `Take ${noun}`,
		description: [
			limit,
			"Its tasks count while you play on a Titan server. It takes one of your contract places until it is done.",
			fees,
		]
			.filter(Boolean)
			.join(" "),
		signIn: `Sign in to take this ${noun}`,
		title: `Take ${c.name}?`,
	};
}
