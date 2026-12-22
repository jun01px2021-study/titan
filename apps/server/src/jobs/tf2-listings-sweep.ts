// Outpost listings: close the ones whose items left the trader's backpack.
// Registered in ./pkg-market.ts.
import { sweepGoneListings } from "../services/tf2/trading/listings/listing-sweep";
import { defineJob } from "./types";

/**
 * Every 5 minutes (UTC), the traders whose listings waited longest, at most
 * SWEEP_OWNERS of them: one Steam read each, so a day never takes more than
 * 5,760 of the site's 20,000 calls. A listing closes on the second read in a
 * row without its items; a read that fails or is private closes nothing.
 */
export const tf2ListingsSweepJob = defineJob({
	name: "tf2-listings-sweep",
	async run(ctx) {
		const result = await sweepGoneListings({ signal: ctx.signal });
		ctx.log("swept Outpost listings", { ...result });
		return result;
	},
	schedule: "2-59/5 * * * *",
});
