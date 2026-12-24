// Work package: casino. The end of every crash round (#155).
import { settleDueRounds } from "../services/casino/crash";
import { defineJob } from "./types";

/**
 * End the rounds that crashed: pay the automatic cash-outs and open the next
 * round. The delayed job queue runs it just after each round's `closesAt`
 * (jobs/stream/arm-rules.ts); the schedule is the backstop, also after a
 * restart. It does not look at the flag `crash`: a round with bets in it still
 * ends and pays out.
 */
export const endCrashJob = defineJob({
	name: "casino-crash-end",
	async run(ctx) {
		const result = await settleDueRounds(new Date());
		ctx.log("ended crash rounds", { ...result });
		if (result.failed.length > 0) {
			await ctx.alert(
				"crash-end-failed",
				`${result.failed.length} crash rounds could not be ended. The next run tries them again.`,
				{ failed: result.failed.slice(0, 20) }
			);
		}
		return result;
	},
	schedule: "*/2 * * * *",
});
