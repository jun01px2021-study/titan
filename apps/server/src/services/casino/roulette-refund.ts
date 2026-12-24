// Refunds of roulette rounds (#848); how they work is in table-refund.ts.
import {
	invalidateRoulette,
	openRound,
	ROULETTE,
	rouletteRef,
} from "./roulette";
import { refundTableRounds } from "./table-refund";

/** End every open round with bets in it, coins given back; how many ended. */
export const refundRouletteRounds = (
	now: Date,
	message: string
): Promise<number> =>
	refundTableRounds(
		{
			game: ROULETTE,
			invalidate: invalidateRoulette,
			name: "Roulette",
			open: openRound,
			ref: rouletteRef,
		},
		now,
		message
	);
