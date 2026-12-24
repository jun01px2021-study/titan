// Plant, water, check in and buy seeds: the rules applied to one plot inside
// the caller's transaction (the website's `withTransaction` or a game event's
// session). The server's clock only; nothing from the client but the choice.
import {
	addBonusDrips,
	dripsAt,
	FARM_RULES,
	type FarmCropId,
	type FarmWaterAmount,
	farmCrop,
	farmDay,
	isFarmBed,
	spendDrips,
	waterToPour,
} from "@hype/contracts/farm-catalog";
import { mongoose } from "@hype/db";
import { applyDeltas } from "@hype/db/lib/wallet";

import type { FarmCtx } from "./context";
import {
	bedsOf,
	cropFields,
	cropsOf,
	freeBed,
	pourInto,
	stillNeeds,
	thirstyCrops,
} from "./crops";
import { FARM_ERRORS } from "./errors";
import {
	clockFields,
	clockOf,
	loadPlot,
	type ObjectId,
	type Plot,
	type PlotCrop,
	savePlot,
	seedCount,
} from "./plot";
import { rollSeed } from "./rolls";

/** The bed a new crop goes in: the one asked for, or the first empty one. */
function bedToPlant(plot: Plot, wanted?: number): number {
	if (wanted === undefined) {
		const bed = freeBed(plot);
		if (bed === null) {
			throw FARM_ERRORS.fieldInUse();
		}
		return bed;
	}
	if (!isFarmBed(wanted, bedsOf(plot))) {
		throw FARM_ERRORS.noBed();
	}
	if (cropsOf(plot).some((crop) => crop.bed === wanted)) {
		throw FARM_ERRORS.bedInUse();
	}
	return wanted;
}

/** Plant one seed from the bag in an empty bed (the first one without `bed`). */
export async function plantCrop(
	ctx: FarmCtx,
	userId: ObjectId,
	cropId: FarmCropId,
	wantedBed?: number
): Promise<Plot> {
	const plot = await loadPlot(userId, ctx.session, ctx.now);
	const bed = bedToPlant(plot, wantedBed);
	const have = seedCount(plot, cropId);
	if (have < 1) {
		throw FARM_ERRORS.noSeed();
	}
	return await savePlot(
		plot,
		{
			$set: {
				...cropFields([
					...cropsOf(plot),
					{
						bed,
						cropId,
						plantedAt: ctx.now,
						runId: new mongoose.Types.ObjectId(),
						water: 0,
					},
				]),
				[`seeds.${cropId}`]: have - 1,
			},
		},
		ctx.session
	);
}

/**
 * Pour 1, 10 or all the drips the crop in `bed` still needs, as far as the
 * meter goes. Without a bed the water goes to every crop that needs it, one
 * after the other in bed order.
 */
export async function waterCrop(
	ctx: FarmCtx,
	userId: ObjectId,
	amount: FarmWaterAmount,
	bed?: number
): Promise<{ plot: Plot; poured: number }> {
	const plot = await loadPlot(userId, ctx.session, ctx.now);
	const here = (crop: PlotCrop) => bed === undefined || crop.bed === bed;
	if (!cropsOf(plot).some(here)) {
		throw FARM_ERRORS.noCrop();
	}
	const thirsty = thirstyCrops(plot).filter(here);
	if (thirsty.length === 0) {
		throw FARM_ERRORS.alreadyRipe();
	}
	const ms = ctx.now.getTime();
	const clock = dripsAt(clockOf(plot), ms);
	const need = thirsty.reduce((sum, crop) => sum + stillNeeds(plot, crop), 0);
	const poured = waterToPour(amount, clock.drips, need);
	if (poured < 1) {
		throw FARM_ERRORS.noDrips();
	}
	const after = await savePlot(
		plot,
		{
			$set: {
				...clockFields(spendDrips(clock, poured, ms)),
				...cropFields(
					pourInto(
						plot,
						thirsty.map((crop) => crop.bed),
						poured,
						ctx.now
					)
				),
			},
		},
		ctx.session
	);
	return { plot: after, poured };
}

/** Once per UTC day: bonus drips (may pass the regen cap) and one rolled seed. */
export async function checkIn(
	ctx: FarmCtx,
	userId: ObjectId
): Promise<{ drips: number; plot: Plot; seed: FarmCropId }> {
	const plot = await loadPlot(userId, ctx.session, ctx.now);
	const today = farmDay(ctx.now);
	if (plot.checkInDay === today) {
		throw FARM_ERRORS.alreadyCheckedIn();
	}
	const ms = ctx.now.getTime();
	const before = dripsAt(clockOf(plot), ms);
	const clock = addBonusDrips(before, FARM_RULES.checkInDrips, ms);
	const seed = rollSeed(ctx.rng);
	const after = await savePlot(
		plot,
		{
			$inc: { [`seeds.${seed}`]: FARM_RULES.checkInSeeds },
			$set: { ...clockFields(clock), checkInDay: today },
		},
		ctx.session
	);
	return { drips: clock.drips - before.drips, plot: after, seed };
}

/** Seed Shop: credits for seeds (a credit sink; ledger reason `farm.seed_buy`). */
export async function buySeeds(
	ctx: FarmCtx,
	userId: ObjectId,
	cropId: FarmCropId,
	quantity: number
): Promise<{ balanceCents: number; costCents: number; plot: Plot }> {
	if (!(Number.isSafeInteger(quantity) && quantity >= 1)) {
		throw FARM_ERRORS.noSeed();
	}
	const plot = await loadPlot(userId, ctx.session, ctx.now);
	const costCents = farmCrop(cropId).priceCents * quantity;
	const balances = await applyDeltas(
		userId,
		{ credits: -costCents },
		{
			meta: { cropId, quantity },
			reason: "farm.seed_buy",
			ref: { id: String(new mongoose.Types.ObjectId()), type: "FarmSeedBuy" },
			session: ctx.session,
		}
	);
	const after = await savePlot(
		plot,
		{ $inc: { [`seeds.${cropId}`]: quantity } },
		ctx.session
	);
	return { balanceCents: balances.credits, costCents, plot: after };
}
