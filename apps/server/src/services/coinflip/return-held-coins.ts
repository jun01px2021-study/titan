// The weekly Lucky Coins reset (../casino/lottery.ts) also covers the coins
// that wait in a coinflip, in the super jackpot (#1770) or on a roulette,
// blackjack, poker or crash table (#848), in a bingo draw (#220), in a round of
// Hold the Beat (#210) or in bets on a vote (#397): those games end and give the
// coins back first, so nobody can keep coins over the reset by putting them into
// a game.
import { JackpotModel, type mongoose } from "@hype/db";

import { refundBingoRounds } from "../casino/bingo-refund";
import { refundBlackjackRounds } from "../casino/blackjack-refund";
import { refundCrashRounds } from "../casino/crash-refund";
import { refundPokerTables } from "../casino/poker-refund";
import { refundRhythmRounds } from "../casino/rhythm-end";
import { refundRouletteRounds } from "../casino/roulette-refund";
import { refundVoteBets } from "../workshop/vote-bet-settle";
import { cancelOpenFlips } from "./coinflips";
import { refundCoinRound } from "./jackpot-refund";
import { invalidateCoinflipReads } from "./read-cache";

const WHY =
	"Lucky Coins were reset with the weekly lottery draw, so this game ended without a winner.";

const WITH_COINS = { coins: { $gt: 0 }, ended: false } as const;

/** End every open game that holds Lucky Coins; returns how many ended. */
export async function returnHeldCoins(now = new Date()): Promise<number> {
	let ended = 0;
	let cancelled: number;
	do {
		// biome-ignore lint/performance/noAwaitInLoops: a limited number at a time
		cancelled = await cancelOpenFlips(
			{ ...WITH_COINS, participantId: null },
			{ message: WHY, now }
		);
		ended += cancelled;
	} while (cancelled > 0);
	const rounds = await JackpotModel.find(WITH_COINS)
		.select("_id")
		.lean<{ _id: mongoose.Types.ObjectId }[]>();
	for (const { _id } of rounds) {
		// biome-ignore lint/performance/noAwaitInLoops: one transaction per round
		if (await refundCoinRound(_id, now, WHY)) {
			ended += 1;
		}
	}
	ended += await refundRouletteRounds(now, WHY);
	ended += await refundBlackjackRounds(now, WHY);
	ended += await refundPokerTables(now, WHY);
	ended += await refundBingoRounds(now, WHY);
	ended += await refundCrashRounds(now, WHY);
	ended += await refundVoteBets(now);
	ended += await refundRhythmRounds(now, WHY);
	if (ended > 0) {
		invalidateCoinflipReads();
	}
	return ended;
}
