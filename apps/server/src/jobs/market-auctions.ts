// Work package: market. The end of every auction (#535).
import { closeDueAuctions } from "../services/market/auction-close";
import { defineJob } from "./types";

/**
 * Close auctions whose time is up: the item to the winner and the credits to
 * the seller, or the item back. The delayed job queue runs it at each
 * auction's end (jobs/stream/arm-rules.ts); the schedule is the backstop. It
 * does not look at the flag `auctions`: what runs still ends and pays out.
 */
export const closeAuctionsJob = defineJob({
	name: "market-close-auctions",
	async run(ctx) {
		const result = await closeDueAuctions(new Date());
		ctx.log("closed auctions", { ...result });
		if (result.failed.length > 0) {
			await ctx.alert(
				"auction-close-failed",
				`${result.failed.length} auctions could not be closed. The next run tries them again.`,
				{ failed: result.failed.slice(0, 20) }
			);
		}
		return result;
	},
	schedule: "*/2 * * * *",
});
