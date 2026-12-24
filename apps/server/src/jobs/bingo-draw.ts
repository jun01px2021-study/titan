// Work package: casino. Every step of the bingo draws (#220).
import { runDueBingo } from "../services/casino/bingo-draw";
import { defineJob } from "./types";

/**
 * Move the bingo draw on: the last call, the start, then the prizes and the
 * next draw. The delayed job queue runs it at each `closesAt` of the round
 * (jobs/stream/arm-rules.ts); the schedule is the backstop. It does not look at
 * the flag `bingo`: a draw with cards in it still ends and pays out.
 */
export const drawBingoJob = defineJob({
	name: "casino-bingo-draw",
	async run(ctx) {
		const result = await runDueBingo(new Date());
		ctx.log("moved bingo draws", { ...result });
		if (result.failed.length > 0) {
			await ctx.alert(
				"bingo-draw-failed",
				`${result.failed.length} bingo draws could not go on. The next run tries them again.`,
				{ failed: result.failed.slice(0, 20) }
			);
		}
		return result;
	},
	schedule: "*/2 * * * *",
});
