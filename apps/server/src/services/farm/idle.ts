// Idle pay: ripe crops left standing earn credits and XP by the hour
// (@hype/contracts/farm-idle). Nothing runs in the background: what waits is
// worked out from the time each crop became ripe (`ripeAt`) and the last
// settlement (`idleAt`), by the server's clock.
//
// Exactly once: collecting pays and moves `idleAt` in one write that matches
// the plot's version, in the caller's transaction. A second press reads a farm
// that was just settled and finds nothing to collect. A harvest settles first,
// so what the crop earned is kept when it leaves its bed, and so does buying a
// building, so the hours before it are paid without its boost.
//
// A ripe crop from before idle pay has no `ripeAt`; it counts from when it was
// planted. The store never holds more than one day's pay, so that is the most
// it can bring.
import type { FarmState } from "@hype/contracts/farm";
import { buildingBoost } from "@hype/contracts/farm-buildings";
import { farmDay, farmWeeklyPay } from "@hype/contracts/farm-catalog";
import {
	FARM_IDLE_DAY,
	type IdleCrop,
	type IdlePay,
	idlePerHour,
	idleStore,
	wholePay,
} from "@hype/contracts/farm-idle";
import { mongoose } from "@hype/db";
import { applyDeltas } from "@hype/db/lib/wallet";

import { grantProfileXp } from "../core/grant-xp";
import type { FarmCtx } from "./context";
import { cropsOf, isRipe } from "./crops";
import { FARM_ERRORS } from "./errors";
import { loadPlot, type ObjectId, type Plot, savePlot } from "./plot";
import { claimWeeklyCredits } from "./weekly-pay";

/** What waits on the farm, with its fractions. */
function storeOf(plot: Plot, now: Date): IdlePay {
	const settled = plot.idleAt?.getTime() ?? 0;
	const crops = cropsOf(plot).flatMap((crop): IdleCrop[] =>
		isRipe(plot, crop)
			? [
					{
						id: crop.cropId,
						since: Math.max(settled, (crop.ripeAt ?? crop.plantedAt).getTime()),
					},
				]
			: []
	);
	return idleStore(
		{ cents: plot.idleCents ?? 0, xp: plot.idleXp ?? 0 },
		crops,
		now.getTime(),
		buildingBoost(plot.buildings)
	);
}

/** `$set` fields that keep what the crops earned up to `now`. */
export function settleFields(plot: Plot, now: Date) {
	const { cents, xp } = storeOf(plot, now);
	return { idleAt: now, idleCents: cents, idleXp: xp };
}

/** Idle pay collected this UTC day. */
const collectedToday = (plot: Plot, now: Date): IdlePay =>
	plot.idleDay === farmDay(now)
		? { cents: plot.idleDayCents ?? 0, xp: plot.idleDayXp ?? 0 }
		: { cents: 0, xp: 0 };

/** What the day still allows of the whole cents and XP that wait. */
function payable(waiting: IdlePay, today: IdlePay): IdlePay {
	const left = (kind: keyof IdlePay) =>
		Math.max(0, Math.min(waiting[kind], FARM_IDLE_DAY[kind] - today[kind]));
	return { cents: left("cents"), xp: left("xp") };
}

/** Idle pay as the farm page shows it. */
export function idleState(
	plot: Plot,
	paidCents: number,
	now: Date
): FarmState["idle"] {
	const waiting = wholePay(storeOf(plot, now));
	const today = collectedToday(plot, now);
	const pay = payable(waiting, today);
	return {
		collect: { ...pay, cents: farmWeeklyPay(paidCents, pay.cents) },
		perDay: { ...FARM_IDLE_DAY },
		perHour: idlePerHour(
			cropsOf(plot)
				.filter((crop) => isRipe(plot, crop))
				.map((crop) => crop.cropId),
			buildingBoost(plot.buildings)
		),
		today,
		waiting,
	};
}

/**
 * Collect the idle pay (ledger reason `farm.idle`): credits up to the day's
 * and the week's limit, XP up to the day's. What a limit holds back goes on
 * waiting. Throws NOTHING_TO_COLLECT and writes nothing then.
 */
export async function collectIdle(
	ctx: FarmCtx,
	userId: ObjectId
): Promise<{ creditsCents: number; plot: Plot; xp: number }> {
	const plot = await loadPlot(userId, ctx.session, ctx.now);
	const store = storeOf(plot, ctx.now);
	const today = collectedToday(plot, ctx.now);
	const pay = payable(wholePay(store), today);
	const creditsCents =
		pay.cents > 0
			? await claimWeeklyCredits(userId, pay.cents, ctx.now, ctx.session)
			: 0;
	if (creditsCents === null) {
		throw FARM_ERRORS.busy();
	}
	if (creditsCents === 0 && pay.xp === 0) {
		throw FARM_ERRORS.nothingToCollect();
	}
	const after = await savePlot(
		plot,
		{
			$set: {
				idleAt: ctx.now,
				idleCents: Math.max(0, store.cents - creditsCents),
				idleDay: farmDay(ctx.now),
				idleDayCents: today.cents + creditsCents,
				idleDayXp: today.xp + pay.xp,
				idleXp: Math.max(0, store.xp - pay.xp),
			},
		},
		ctx.session
	);
	const line = {
		meta: { source: ctx.source },
		reason: "farm.idle",
		ref: { id: new mongoose.Types.ObjectId(), type: "FarmIdlePay" },
	};
	if (creditsCents > 0) {
		await applyDeltas(
			userId,
			{ credits: creditsCents },
			{ ...line, session: ctx.session }
		);
	}
	let xp = 0;
	if (pay.xp > 0) {
		const granted = await grantProfileXp(userId, pay.xp, line, ctx.session);
		if (granted === null) {
			throw FARM_ERRORS.profileNotFound();
		}
		xp = granted;
	}
	return { creditsCents, plot: after, xp };
}
