// Card payments whose Polar webhook never reached us: once an hour, the paid
// orders of the last three days are compared with ours, and those we do not
// have go through the webhook's own handling
// (services/commerce/recover-orders.ts). Idempotent per Polar order.
import { ENV } from "../env.server";
import { withBannedChargeBackstop } from "../services/commerce/banned-charges";
import { postMissedAlerts } from "../services/commerce/payment-outcome";
import { createPolarFulfilment } from "../services/commerce/polar";
import {
	polarClient,
	polarProductIds,
} from "../services/commerce/polar-client";
import {
	type PolarOrdersApi,
	RECOVER_WINDOW_MS,
	recoverPaidOrders,
} from "../services/commerce/recover-orders";
import { defineJob, type JobContext } from "./types";

/** One run against `api`, or without asking Polar when it is null. */
export async function runRecoverCardOrders(
	ctx: Pick<JobContext, "alert" | "log" | "signal">,
	api: PolarOrdersApi | null,
	ids = polarProductIds
) {
	const { orderPaid } = withBannedChargeBackstop(
		createPolarFulfilment(ids),
		ids
	);
	const run = api
		? await recoverPaidOrders({ api, fulfil: orderPaid, signal: ctx.signal })
		: null;
	// Alerts of failed payments that a restart kept from being posted.
	const alertsPosted = await postMissedAlerts(
		new Date(Date.now() - RECOVER_WINDOW_MS)
	);
	const recovered = run?.recovered ?? [];
	const undelivered = run?.undelivered ?? [];
	const unsettled = run?.unsettled ?? [];
	const missed = recovered.length + undelivered.length;
	if (missed > 0) {
		await ctx.alert(
			"card-orders-recovered",
			`${missed} paid Polar order(s) never reached us by webhook and were handled now: ${recovered.length} delivered or in the order queue, ${undelivered.length} not deliverable. Check the webhook endpoint in Polar.`,
			{
				recovered: recovered.slice(0, 20),
				undelivered: undelivered.slice(0, 20),
			}
		);
	}
	if (unsettled.length > 0) {
		await ctx.alert(
			"card-orders-unsettled",
			`${unsettled.length} paid Polar order(s) that never reached us could not be handled. The job tries again every hour until they are three days old; after that they need staff.`,
			{ unsettled: unsettled.slice(0, 20) }
		);
	}
	const result = {
		alertsPosted,
		checked: run?.checked ?? 0,
		recovered: recovered.length,
		undelivered: undelivered.length,
		unsettled: unsettled.length,
	};
	ctx.log("compared paid Polar orders with ours", result);
	return result;
}

export const recoverCardOrders = defineJob({
	name: "commerce-recover-card-orders",
	run: (ctx) =>
		runRecoverCardOrders(
			ctx,
			// Without a token (tests, a fresh checkout) Polar is not asked.
			ENV.POLAR_ACCESS_TOKEN ? polarClient().orders : null
		),
	schedule: "29 * * * *", // hourly
});
