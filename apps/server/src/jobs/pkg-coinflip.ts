// Work package: coinflip. Extra scheduled jobs owned by this package (append here).
import { valueStakesOpen } from "../lib/value-stakes";
import { expireOpenCoinflips } from "../services/coinflip/coinflips";
import {
	countOpenStakes,
	returnOpenStakes,
} from "../services/coinflip/return-open-stakes";
import { defineJob, type Job } from "./types";

/**
 * Cancel open coinflips nobody joined within COINFLIP_EXPIRY_MS (new; legacy
 * kept the host's items locked forever) and return the items to the host.
 * The delayed job queue runs it when an open flip reaches its expiry
 * (jobs/stream/arm-rules.ts); the hourly schedule is the backstop. While item
 * stakes are closed (#1770) it also counts what the open games still hold and
 * gives it back: one log line per game, nothing on the next run.
 */
export const expireCoinflips = defineJob({
	name: "coinflip-expire-open",
	async run(ctx) {
		const result = await expireOpenCoinflips();
		ctx.log("expired open coinflips", result);
		if (!valueStakesOpen()) {
			ctx.log("open stakes", await countOpenStakes());
			ctx.log("open stakes returned", await returnOpenStakes(ctx.log));
		}
		return result;
	},
	schedule: "17 * * * *", // hourly backstop at :17
});

export const coinflipJobs: Job[] = [expireCoinflips];
