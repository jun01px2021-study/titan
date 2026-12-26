// Farm land: buy the next plot of land, better soil for one bed, and the
// farm's buildings. All are paid with credits in the caller's transaction,
// and all name what the player saw: the number of the new bed, the bed and
// its next tier, or the building. A second press or a second tab names
// something the farm already has and is refused, so nothing is bought twice.
import {
	type FarmBuildingId,
	farmBuilding,
	ownedBuildings,
} from "@hype/contracts/farm-buildings";
import { isFarmBed } from "@hype/contracts/farm-catalog";
import { nextLand, nextSoil } from "@hype/contracts/farm-land";
import { mongoose } from "@hype/db";
import { applyDeltas } from "@hype/db/lib/wallet";

import type { FarmCtx } from "./context";
import { bedsOf, soilFields, soilOf } from "./crops";
import { FARM_ERRORS } from "./errors";
import { settleFields } from "./idle";
import { loadPlot, type ObjectId, type Plot, savePlot } from "./plot";

interface Bought {
	balanceCents: number;
	costCents: number;
	plot: Plot;
}

/** Takes `costCents` from the player's wallet; returns the credits left. */
export async function pay(
	ctx: FarmCtx,
	userId: ObjectId,
	costCents: number,
	line: { meta: Record<string, unknown>; reason: string; type: string }
): Promise<number> {
	const balances = await applyDeltas(
		userId,
		{ credits: -costCents },
		{
			meta: line.meta,
			reason: line.reason,
			ref: { id: String(new mongoose.Types.ObjectId()), type: line.type },
			session: ctx.session,
		}
	);
	return balances.credits;
}

/** Buy the plot of land that becomes bed `bed` (ledger reason `farm.land_buy`). */
export async function buyLand(
	ctx: FarmCtx,
	userId: ObjectId,
	bed: number
): Promise<Bought> {
	const plot = await loadPlot(userId, ctx.session, ctx.now);
	const next = nextLand(bedsOf(plot));
	if (next?.bed !== bed) {
		throw FARM_ERRORS.landNotForSale();
	}
	const balanceCents = await pay(ctx, userId, next.priceCents, {
		meta: { bed },
		reason: "farm.land_buy",
		type: "FarmLandBuy",
	});
	const after = await savePlot(plot, { $inc: { land: 1 } }, ctx.session);
	return { balanceCents, costCents: next.priceCents, plot: after };
}

/**
 * Put up building `id`, once (`farm.building_buy`). The idle pay of the hours
 * before is settled first: a building raises only what the crops earn from
 * now on.
 */
export async function buyBuilding(
	ctx: FarmCtx,
	userId: ObjectId,
	id: FarmBuildingId
): Promise<Bought> {
	const plot = await loadPlot(userId, ctx.session, ctx.now);
	const owned = ownedBuildings(plot.buildings);
	if (owned.includes(id)) {
		throw FARM_ERRORS.buildingNotForSale();
	}
	const { priceCents } = farmBuilding(id);
	const balanceCents = await pay(ctx, userId, priceCents, {
		meta: { building: id },
		reason: "farm.building_buy",
		type: "FarmBuildingBuy",
	});
	const after = await savePlot(
		plot,
		{ $set: { ...settleFields(plot, ctx.now), buildings: [...owned, id] } },
		ctx.session
	);
	return { balanceCents, costCents: priceCents, plot: after };
}

/** Put soil of `tier` in bed `bed`, one tier at a time (`farm.soil_buy`). */
export async function buySoil(
	ctx: FarmCtx,
	userId: ObjectId,
	bed: number,
	tier: number
): Promise<Bought> {
	const plot = await loadPlot(userId, ctx.session, ctx.now);
	if (!isFarmBed(bed, bedsOf(plot))) {
		throw FARM_ERRORS.noBed();
	}
	const next = nextSoil(soilOf(plot, bed));
	if (next?.tier !== tier) {
		throw FARM_ERRORS.soilNotForSale();
	}
	const { priceCents } = next.soil;
	const balanceCents = await pay(ctx, userId, priceCents, {
		meta: { bed, tier },
		reason: "farm.soil_buy",
		type: "FarmSoilBuy",
	});
	const after = await savePlot(
		plot,
		{ $set: soilFields(plot, bed, tier, ctx.now) },
		ctx.session
	);
	return { balanceCents, costCents: priceCents, plot: after };
}
