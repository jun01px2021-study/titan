// The crops in a farm's beds: read from the plot, chosen by bed, watered and
// written back. Beds are numbered from 1; every farm has `FARM_RULES.cropBeds`
// and land adds to them. The soil of a bed decides how much water its crop
// takes (@hype/contracts/farm-land).
//
// Farms saved while a farm had one field keep that crop in `crop`. `cropsOf`
// reads it as the crop of the first free bed (bed 1 on every such farm), with
// its own water, planting time and run id, so it goes on growing and pays
// once. The next write to any bed stores every crop in `crops` and clears
// `crop` (`cropFields`); nothing has to run over the database first.
import { farmCrop } from "@hype/contracts/farm-catalog";
import { farmBeds, waterInSoil } from "@hype/contracts/farm-land";

import type { Plot, PlotCrop } from "./plot";

export type Beds = Pick<Plot, "crop" | "crops" | "land" | "soil">;

/** The fields to read from the database for a `Beds`. */
export const BED_FIELDS = { crop: 1, crops: 1, land: 1, soil: 1 } as const;

const byBed = (a: PlotCrop, b: PlotCrop) => a.bed - b.bed;

/** How many crops the farm grows at the same time. */
export const bedsOf = (plot: Beds): number => farmBeds(plot.land);

/** The soil tier of a bed, 0 for plain dirt. */
export const soilOf = (plot: Beds, bed: number): number =>
	plot.soil?.[bed] ?? 0;

/** The lowest bed number no crop stands in. */
function firstFree(crops: readonly PlotCrop[]): number {
	const used = new Set(crops.map((c) => c.bed));
	let bed = 1;
	while (used.has(bed)) {
		bed += 1;
	}
	return bed;
}

/** Every crop on the farm, in bed order. */
export function cropsOf(plot: Beds): PlotCrop[] {
	const crops = [...(plot.crops ?? [])];
	if (plot.crop) {
		crops.push({ ...plot.crop, bed: firstFree(crops) });
	}
	return crops.sort(byBed);
}

/** The first empty bed, null when every bed is in use. */
export function freeBed(plot: Beds): number | null {
	const bed = firstFree(cropsOf(plot));
	return bed <= bedsOf(plot) ? bed : null;
}

/** `$set` fields that store the farm's crops. */
export const cropFields = (crops: readonly PlotCrop[]) => ({
	crop: null,
	crops: [...crops].sort(byBed),
});

/** Drips a crop needs from planting to Harvest in its bed. */
export const cropNeed = (plot: Beds, crop: PlotCrop): number =>
	waterInSoil(farmCrop(crop.cropId).water, soilOf(plot, crop.bed));

/** Drips a crop still needs (0 once it is ripe). */
export const stillNeeds = (plot: Beds, crop: PlotCrop): number =>
	Math.max(0, cropNeed(plot, crop) - crop.water);

/** True once the crop has all the water it needs. */
export const isRipe = (plot: Beds, crop: PlotCrop): boolean =>
	stillNeeds(plot, crop) === 0;

/** The crops that still need water, in bed order. */
export const thirstyCrops = (plot: Beds): PlotCrop[] =>
	cropsOf(plot).filter((crop) => !isRipe(plot, crop));

/**
 * The one crop to name where only one fits (the friends list, a plugin from
 * before five beds): the first ripe one, else the first in bed order.
 */
export function leadCrop(plot: Beds): PlotCrop | null {
	const crops = cropsOf(plot);
	return crops.find((crop) => isRipe(plot, crop)) ?? crops[0] ?? null;
}

/**
 * Pour `drips` into the crops of `beds`, filling them one after the other in
 * bed order. A crop that has all its water is ripe from `now`. Returns every
 * crop of the farm, ready for `cropFields`.
 */
export function pourInto(
	plot: Beds,
	beds: readonly number[],
	drips: number,
	now: Date
): PlotCrop[] {
	let left = drips;
	return cropsOf(plot).map((crop) => {
		if (!beds.includes(crop.bed)) {
			return crop;
		}
		const need = stillNeeds(plot, crop);
		const poured = Math.min(left, need);
		left -= poured;
		return {
			...crop,
			water: crop.water + poured,
			...(poured > 0 && poured === need ? { ripeAt: now } : {}),
		};
	});
}

/** `$set` fields that put soil of `tier` in `bed`. A crop there that has
 * enough water for the better soil is ripe from `now`. */
export function soilFields(plot: Beds, bed: number, tier: number, now: Date) {
	const better = { ...plot, soil: { ...plot.soil, [bed]: tier } };
	return {
		...cropFields(
			cropsOf(plot).map((crop) =>
				crop.bed === bed && !isRipe(plot, crop) && isRipe(better, crop)
					? { ...crop, ripeAt: now }
					: crop
			)
		),
		[`soil.${bed}`]: tier,
	};
}
