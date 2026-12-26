// Work package: market. Extra scheduled jobs owned by this package (append here).
import { askPausedSellers } from "../services/market/mysterybox-show";
import { expireOffers } from "../services/market/trades";
import { sweepLiveTradesJob } from "./live-trades";
import { closeAuctionsJob } from "./market-auctions";
import { expireBuyOrdersJob, marketDailyBucketsJob } from "./market-exchange";
import { outpostAutoBumpJob } from "./outpost-auto-bump";
import { tf2ItemPricesJob } from "./tf2-item-prices";
import { tf2ListingsSweepJob } from "./tf2-listings-sweep";
import { tradePostsSweepJob } from "./trade-posts-sweep";
import { defineJob, type Job } from "./types";

/**
 * Legacy check_offers.php: expire pending trade offers 14 days after creation.
 * The delayed job queue runs it at each pending offer's expiry
 * (jobs/stream/arm-rules.ts); the hourly schedule is the backstop.
 */
export const expireTradeOffersJob = defineJob({
	name: "expire-trade-offers",
	async run(ctx) {
		const result = await expireOffers(new Date());
		ctx.log("expired trade offers", result);
		return result;
	},
	schedule: "19 * * * *",
});

/**
 * Ask the sellers of bundles from before the items were in view, once each,
 * to show them or take them back (services/market/mysterybox-show.ts).
 */
export const askPausedBundleSellersJob = defineJob({
	name: "market-ask-paused-bundle-sellers",
	async run(ctx) {
		const result = await askPausedSellers(new Date());
		ctx.log("asked the sellers of paused bundles", result);
		return result;
	},
	schedule: "41 * * * *",
});

export const marketJobs: Job[] = [
	expireTradeOffersJob,
	askPausedBundleSellersJob,
	tradePostsSweepJob,
	tf2ListingsSweepJob,
	outpostAutoBumpJob,
	tf2ItemPricesJob,
	expireBuyOrdersJob,
	marketDailyBucketsJob,
	closeAuctionsJob,
	sweepLiveTradesJob,
];
