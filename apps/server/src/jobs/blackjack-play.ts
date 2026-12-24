// Work package: casino. The deal, missed turns and the end of every blackjack
// round (#848).
import { playDueRounds } from "../services/casino/blackjack";
import { defineJob } from "./types";

/**
 * Move on the rounds whose time is up: deal after betting, stand for a player
 * who missed the turn, and pay when that was the last one. The delayed job
 * queue runs it at each round's `closesAt` (jobs/stream/arm-rules.ts); the
 * schedule is the backstop. It does not look at the flag `blackjack`: a round
 * with bets in it still ends and pays out.
 */
export const playBlackjackJob = defineJob({
	name: "casino-blackjack-play",
	async run(ctx) {
		const result = await playDueRounds(new Date());
		ctx.log("moved blackjack rounds on", { ...result });
		if (result.failed.length > 0) {
			await ctx.alert(
				"blackjack-play-failed",
				`${result.failed.length} blackjack rounds could not go on. The next run tries them again.`,
				{ failed: result.failed.slice(0, 20) }
			);
		}
		return result;
	},
	schedule: "*/2 * * * *",
});
