// Work package: market. Live trades nobody looks at any more (#535).
import { sweepLiveTrades } from "../services/market/live-trade-close";
import { defineJob } from "./types";

/**
 * Close old invites and tables that both players left. Nothing on a table is
 * held, so nothing waits for this job; it frees the seat and dates the end.
 * It does not look at the flag `liveTrades`: a table that was open when the
 * flag went off is closed all the same.
 */
export const sweepLiveTradesJob = defineJob({
	name: "market-sweep-live-trades",
	async run(ctx) {
		const result = await sweepLiveTrades(new Date());
		ctx.log("swept live trades", { ...result });
		return result;
	},
	schedule: "*/3 * * * *",
});
