// The weekly Lucky Coins reset and crash rounds (#155). A round that crashed is
// ended first, so nobody gets a lost bet back; how the refund works is in
// table-refund.ts.
import {
	CRASH,
	crashRef,
	invalidateCrash,
	openRound,
	settleDueRounds,
} from "./crash";
import { refundTableRounds } from "./table-refund";

/** End every open round with bets in it, coins given back; how many ended. */
export async function refundCrashRounds(
	now: Date,
	message: string
): Promise<number> {
	await settleDueRounds(now);
	return await refundTableRounds(
		{
			game: CRASH,
			invalidate: invalidateCrash,
			name: "Crash",
			open: openRound,
			ref: crashRef,
		},
		now,
		message
	);
}
