// Work package: casino. The deal, missed turns and long breaks at the poker
// tables (#848).
import { playDueRounds } from "../services/casino/poker";
import { refundPokerTables } from "../services/casino/poker-refund";
import { isFlagEnabled } from "../services/core/flags";
import { defineJob } from "./types";

const CLOSED =
	"The poker tables are closed for now, so your Lucky Coins are back in your wallet.";

/**
 * Move on the hands whose time is up: deal when two players are ready, check or
 * fold for a player who missed the turn, and give away the chairs of players
 * who sat out too long. The delayed job queue runs it at each hand's `closesAt`
 * (jobs/stream/arm-rules.ts); the schedule is the backstop. While the flag
 * `poker` is off it gives every coin at the tables back instead: nobody can see
 * the pages then, so no hand could be played fairly to its end.
 */
export const playPokerJob = defineJob({
	name: "casino-poker-play",
	async run(ctx) {
		const now = new Date();
		if (!(await isFlagEnabled("poker"))) {
			const closed = await refundPokerTables(now, CLOSED);
			ctx.log("poker is off, tables closed", { closed });
			return { closed };
		}
		const result = await playDueRounds(now);
		ctx.log("moved poker hands on", { ...result });
		if (result.failed.length > 0) {
			await ctx.alert(
				"poker-play-failed",
				`${result.failed.length} poker hands or chairs could not go on. The next run tries them again.`,
				{ failed: result.failed.slice(0, 20) }
			);
		}
		return result;
	},
	schedule: "*/2 * * * *",
});
