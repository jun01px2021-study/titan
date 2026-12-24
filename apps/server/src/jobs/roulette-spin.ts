// Work package: casino. The spin of every roulette round (#848).
import { settleDueRounds } from "../services/casino/roulette";
import { defineJob } from "./types";

/**
 * Spin the rounds whose betting time is over: pay the winners and open the
 * next round. The delayed job queue runs it at each round's `closesAt`
 * (jobs/stream/arm-rules.ts); the schedule is the backstop. It does not look
 * at the flag `roulette`: a round with bets in it still ends and pays out.
 */
export const spinRouletteJob = defineJob({
	name: "casino-roulette-spin",
	async run(ctx) {
		const result = await settleDueRounds(new Date());
		ctx.log("spun roulette rounds", { ...result });
		if (result.failed.length > 0) {
			await ctx.alert(
				"roulette-spin-failed",
				`${result.failed.length} roulette rounds could not be spun. The next run tries them again.`,
				{ failed: result.failed.slice(0, 20) }
			);
		}
		return result;
	},
	schedule: "*/2 * * * *",
});
