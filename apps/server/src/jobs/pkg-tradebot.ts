// Work package: tradebot. Expire bot orders nobody paid in time and surface
// what needs staff: accepted orders that are stuck (bot down, fulfil rejected,
// escrow) and withdrawals the bot could not finish.

import { setGauge } from "../lib/metrics";
import {
	countStuckOrders,
	expireStaleOrders,
} from "../services/tradebot/orders";
import { countPayoutsForStaff } from "../services/tradebot/payouts-admin";
import { defineJob, type Job } from "./types";

/**
 * The delayed job queue runs it when a pending order's expiresAt plus the
 * grace has passed (jobs/stream/arm-rules.ts). The 15 minute schedule is the
 * backstop and keeps the stuck-order gauge and alert fresh.
 */
export const expireKeyOrders = defineJob({
	name: "tradebot-expire-orders",
	async run(ctx) {
		const expired = await expireStaleOrders();
		const stuck = await countStuckOrders();
		ctx.log("expired key payment orders", { expired });
		setGauge("hype_tradebot_stuck_orders", stuck);
		if (stuck > 0) {
			// Needs staff: /admin/commerce/key-payments, "stuck" filter.
			await ctx.alert(
				"stuck-orders",
				`${stuck} key payment order(s) stuck in accepted: /admin/commerce/key-payments (filter: stuck)`,
				{ stuck }
			);
		}
		const payouts = await countPayoutsForStaff();
		setGauge("hype_tradebot_payouts_review", payouts);
		if (payouts > 0) {
			await ctx.alert(
				"payouts-review",
				`${payouts} withdrawal(s) the trade bot could not finish: /admin/commerce/key-payments/payouts`,
				{ payouts }
			);
		}
		return { expired, payouts, stuck };
	},
	schedule: "*/15 * * * *",
});

export const tradebotJobs: Job[] = [expireKeyOrders];
