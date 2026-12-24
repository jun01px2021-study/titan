// Card payments whose Polar webhook never reached us: once an hour, the paid
// orders of the last three days are compared with ours, and those we do not
// have go through the webhook's own handling
// (services/commerce/recover-orders.ts). With POLAR_TAKE_BACK_LOST_DISPUTES on
// (off by default) the same run then takes back what orders with a lost
// chargeback granted (services/commerce/lost-disputes.ts). Idempotent per
// Polar order.
import { ENV } from "../env.server";
import { withBannedChargeBackstop } from "../services/commerce/banned-charges";
import {
	type LostDisputesSummary,
	type PolarDisputesApi,
	takeBackLostDisputes,
} from "../services/commerce/lost-disputes";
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

type RunContext = Pick<JobContext, "alert" | "log" | "signal">;

/** Lost chargebacks: returns how many orders were taken back. */
export async function runLostDisputes(
	ctx: RunContext,
	api: PolarDisputesApi
): Promise<number> {
	let run: LostDisputesSummary;
	try {
		run = await takeBackLostDisputes(api, ctx.signal);
	} catch (error) {
		await ctx.alert(
			"card-disputes-unread",
			"Lost chargebacks at Polar could not be read, so nothing is taken back for them. Check that the Polar access token has the scope disputes:read.",
			{ error: error instanceof Error ? error.message : String(error) }
		);
		return 0;
	}
	const { failed, reverted } = run;
	if (reverted.length > 0) {
		await ctx.alert(
			"card-disputes-lost",
			`${reverted.length} card payment(s) were charged back. What they granted was taken back as far as the player still had it; staff got a message about the rest.`,
			{ orders: reverted.slice(0, 20) }
		);
	}
	if (failed.length > 0) {
		await ctx.alert(
			"card-disputes-failed",
			`${failed.length} card payment(s) were charged back, but what they granted could not be taken back. The job tries again every hour.`,
			{ failed: failed.slice(0, 20) }
		);
	}
	return reverted.length;
}

/** One run against `api`, or without asking Polar when it is null. */
export async function runRecoverCardOrders(
	ctx: RunContext,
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

/**
 * The whole job. Lost chargebacks come after the recovery, so an order that
 * was recovered just now is taken back in the same run.
 */
export async function runCardOrders(
	ctx: RunContext,
	polar: { disputes: PolarDisputesApi; orders: PolarOrdersApi } | null,
	takeBackLost: boolean,
	ids = polarProductIds
) {
	const run = await runRecoverCardOrders(ctx, polar?.orders ?? null, ids);
	const chargedBack =
		polar && takeBackLost ? await runLostDisputes(ctx, polar.disputes) : 0;
	return { ...run, chargedBack };
}

export const recoverCardOrders = defineJob({
	name: "commerce-recover-card-orders",
	run: (ctx) =>
		runCardOrders(
			ctx,
			// Without a token (tests, a fresh checkout) Polar is not asked.
			ENV.POLAR_ACCESS_TOKEN ? polarClient() : null,
			ENV.POLAR_TAKE_BACK_LOST_DISPUTES === true
		),
	schedule: "29 * * * *", // hourly
});
