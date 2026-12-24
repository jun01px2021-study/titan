// Work package: casino. The bets on every vote that ended (#397).
import { endDueVoteBets } from "../services/workshop/vote-bet-settle";
import { defineJob } from "./types";

/**
 * Pay or give back the bets on votes whose end date passed. The delayed job
 * queue runs it at each pool's `endsAt` (jobs/stream/arm-rules.ts); the
 * schedule is the backstop.
 */
export const settleVoteBetsJob = defineJob({
	name: "settle-vote-bets",
	async run(ctx) {
		const result = await endDueVoteBets(new Date());
		ctx.log("ended bets on votes", { ...result });
		if (result.failed.length > 0) {
			await ctx.alert(
				"vote-bets-failed",
				`The bets on ${result.failed.length} votes could not be ended. The next run tries them again.`,
				{ failed: result.failed.slice(0, 20) }
			);
		}
		return result;
	},
	schedule: "*/5 * * * *",
});
