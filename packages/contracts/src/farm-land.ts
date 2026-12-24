/**
 * Titan Farm land: beds bought on top of the ones every farm has, and the soil
 * in each bed. Land is paid with credits and each plot costs more than the
 * one before it. Better soil means a crop in that bed needs less water, so it
 * grows faster. Shared by the server (which decides) and the web. Zod free.
 */
import { FARM_RULES } from "./farm-catalog";

/** Price (cents) of each plot of land, in the order they are bought. */
export const FARM_LAND_PRICES = [5000, 10_000, 20_000, 40_000, 80_000] as const;

export interface FarmSoil {
	/** Percent less water a crop needs in it. */
	lessWater: number;
	name: string;
	/** Price (cents) from the tier below; 0 for the soil every bed starts with. */
	priceCents: number;
}

/** Soil tiers, from the one every bed starts with (0) to the best. */
export const FARM_SOILS: readonly [FarmSoil, ...FarmSoil[]] = [
	{ lessWater: 0, name: "Plain dirt", priceCents: 0 },
	{ lessWater: 10, name: "Jarate compost", priceCents: 2500 },
	{ lessWater: 20, name: "Mann Co. topsoil", priceCents: 7500 },
	{ lessWater: 30, name: "Australium soil", priceCents: 20_000 },
];

/** Most beds a farm can have. */
export const FARM_MAX_BEDS = FARM_RULES.cropBeds + FARM_LAND_PRICES.length;

const whole = (value: number | undefined, max: number): number =>
	Math.min(max, Math.max(0, Math.floor(value ?? 0)));

/** Beds of a farm that bought `land` plots. */
export const farmBeds = (land: number | undefined): number =>
	FARM_RULES.cropBeds + whole(land, FARM_LAND_PRICES.length);

/** The next plot of land for sale to a farm with `beds` beds, null when it has them all. */
export function nextLand(
	beds: number
): { bed: number; priceCents: number } | null {
	const priceCents = FARM_LAND_PRICES[beds - FARM_RULES.cropBeds];
	return priceCents === undefined ? null : { bed: beds + 1, priceCents };
}

/** The soil of a tier; an unknown tier is read as the nearest one there is. */
export const farmSoil = (tier: number | undefined): FarmSoil =>
	FARM_SOILS[whole(tier, FARM_SOILS.length - 1)] ?? FARM_SOILS[0];

/** The tier after `tier` with its soil, null at the best one. */
export function nextSoil(
	tier: number
): { soil: FarmSoil; tier: number } | null {
	const soil = FARM_SOILS[tier + 1];
	return soil ? { soil, tier: tier + 1 } : null;
}

/** Drips a crop that takes `water` needs in soil of `tier`. */
export const waterInSoil = (water: number, tier: number | undefined): number =>
	Math.ceil((water * (100 - farmSoil(tier).lessWater)) / 100);
