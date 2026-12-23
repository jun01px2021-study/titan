// Scheduled job of player hire (listed in jobs/pkg-progression.ts).
import { defineJob } from "../../jobs/types";
import { sweepHireJobs } from "./work";

/**
 * `hire-sweep` (every minute): questions nobody answered, jobs the game server
 * went silent about, and jobs nobody came back to.
 */
export const hireSweepJob = defineJob({
	name: "hire-sweep",
	async run(ctx) {
		const result = await sweepHireJobs(ctx.startedAt, ctx.signal);
		if (result.ended + result.expired + result.paused > 0) {
			ctx.log("player hire", { ...result });
		}
		return result;
	},
	schedule: "* * * * *",
});
