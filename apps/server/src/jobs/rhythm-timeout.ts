// Work package: casino. Rounds of Hold the Beat (#210) that nobody finished.
import { endDueRhythm } from "../services/casino/rhythm-end";
import { defineJob } from "./types";

/**
 * End rounds without a result as a loss. A player who starts again does not
 * wait for it: a new round ends the old one first. It does not look at the flag
 * `rhythm`: a round that was open when the game went off still ends.
 */
export const endRhythmJob = defineJob({
	name: "casino-rhythm-timeout",
	async run(ctx) {
		const result = await endDueRhythm(new Date());
		ctx.log("ended rhythm rounds", { ...result });
		if (result.failed.length > 0) {
			await ctx.alert(
				"rhythm-timeout-failed",
				`${result.failed.length} rounds of Hold the Beat could not end. The next run tries them again.`,
				{ failed: result.failed.slice(0, 20) }
			);
		}
		return result;
	},
	schedule: "*/2 * * * *",
});
