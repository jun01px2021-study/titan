// Work package: casino. The deal, missed turns and long breaks at the poker
// tables (#848).
import { playDueRounds } from "../services/casino/poker";
import {
	isStaffTable,
	refundPokerTables,
} from "../services/casino/poker-refund";
import { isFlagEnabled } from "../services/core/flags";
import { defineJob } from "./types";

const CLOSED =
	"The poker tables are closed for now, so your Lucky Coins are back in your wallet.";

/**
 * Move on the hands whose time is up: deal when two players are ready, check or
 * fold for a player who missed the turn, and give away the chairs of players
 * who sat out too long. The delayed job queue runs it at each hand's `closesAt`
 * (jobs/stream/arm-rules.ts); the schedule is the backstop. While the flag
 * `poker` is off it first gives every coin back at each table a player sits at:
 * players cannot see the pages then, so no hand could be played fairly to its
 * end. A table with admins alone goes on, because they can: it is their trial.
 */
export const playPokerJob = defineJob({
	name: "casino-poker-play",
	async run(ctx) {
		const now = new Date();
		let closed = 0;
		if (!(await isFlagEnabled("poker"))) {
			closed = await refundPokerTables(now, CLOSED, isStaffTable);
			ctx.log("poker is off, tables of players closed", { closed });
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
		return { ...result, closed };
	},
	schedule: "*/2 * * * *",
});
