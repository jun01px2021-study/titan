// Work package: tradebot. Expire bot orders nobody paid in time and surface
// what needs staff: accepted orders that are stuck (bot down, fulfil rejected,
// escrow), withdrawals the bot could not finish, and a line of withdrawals that
// waits for Steam or stands still.

import { ENV } from "../env.server";
import { setGauge } from "../lib/metrics";
import { tradebotConfigFromEnv } from "../services/tradebot/config";
import {
	countStuckOrders,
	expireStaleOrders,
} from "../services/tradebot/orders";
import {
	countPayoutsForStaff,
	countPayoutsWaitingForSteam,
	payoutLineStuckSince,
} from "../services/tradebot/payouts-admin";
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
		const config = tradebotConfigFromEnv(ENV);
		const waiting = await countPayoutsWaitingForSteam(config);
		setGauge("hype_tradebot_payouts_steam_wait", waiting);
		if (waiting > 0) {
			await ctx.alert(
				"payouts-steam-wait",
				"The trade bot sends no withdrawals: Steam has not answered about the next player's bans for 30 minutes or more. Wait, or take that one back and deliver it by hand: /admin/commerce/key-payments/payouts",
				{ waiting }
			);
		}
		const since = await payoutLineStuckSince(config);
		setGauge("hype_tradebot_payouts_line_stuck", since ? 1 : 0);
		if (since) {
			await ctx.alert(
				"payouts-line-stuck",
				"The trade bot has taken no withdrawal for an hour or more, and approved ones wait. Check that the bot runs and can read its items, or take one back and deliver it by hand: /admin/commerce/key-payments/payouts",
				{ since: since.toISOString() }
			);
		}
		return { expired, payouts, since, stuck, waiting };
	},
	schedule: "*/15 * * * *",
});

export const tradebotJobs: Job[] = [expireKeyOrders];
