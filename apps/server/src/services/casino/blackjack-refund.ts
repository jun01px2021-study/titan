// Refunds of blackjack rounds (#848), also in the middle of a turn: every coin
// a seat put in goes back; how they work is in table-refund.ts.
import {
	BLACKJACK,
	blackjackRef,
	invalidateBlackjack,
	openRound,
} from "./blackjack-rounds";
import { refundTableRounds } from "./table-refund";

/** End every open round with bets in it, coins given back; how many ended. */
export const refundBlackjackRounds = (
	now: Date,
	message: string
): Promise<number> =>
	refundTableRounds(
		{
			game: BLACKJACK,
			invalidate: invalidateBlackjack,
			name: "Blackjack",
			open: openRound,
			ref: blackjackRef,
		},
		now,
		message
	);
