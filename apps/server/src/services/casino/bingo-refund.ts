// Refunds of bingo draws (#220); how they work is in table-refund.ts.
import { BINGO, bingoRef, invalidateBingo, openBingoRound } from "./bingo";
import { refundTableRounds } from "./table-refund";

/** End the open draw when it has cards, coins given back; how many ended. */
export const refundBingoRounds = (
	now: Date,
	message: string
): Promise<number> =>
	refundTableRounds(
		{
			game: BINGO,
			invalidate: invalidateBingo,
			name: "Bingo",
			open: openBingoRound,
			ref: bingoRef,
		},
		now,
		message
	);
