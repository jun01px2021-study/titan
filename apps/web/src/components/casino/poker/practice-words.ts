// What the practice table says (#848). Free of React, like ./words.
import type { PokerView } from "@hype/contracts/poker";

import { PRACTICE_STACK } from "./practice";
import { isLive, seatAt } from "./table-state";
import { nameOf, practiceCoinWords } from "./words";

/** The line on the table; there is no clock here. */
export function practiceStatus({ last, mine, round }: PokerView): string {
	if (!round.playing || round.turn === null) {
		return last ? "The hand is over" : "Five bots are ready";
	}
	return round.turn === mine
		? "Your turn"
		: `${nameOf(seatAt(round.seats, round.turn))} plays`;
}

/** What the bar says while the player has nothing to decide. */
export function practiceWait({ last, mine, round }: PokerView): string {
	const seat = seatAt(round.seats, mine);
	if (round.playing) {
		if (!(seat && isLive(seat))) {
			return "You folded. The bots finish the hand.";
		}
		return seat.stack === 0
			? "You are all in. The cards decide."
			: "Your turn comes soon.";
	}
	if (seat?.stack === 0) {
		return `You are out of coins. The next hand brings you ${practiceCoinWords(PRACTICE_STACK)}.`;
	}
	return last
		? "The next hand starts when you want."
		: "Take your time: there is no clock at this table.";
}
