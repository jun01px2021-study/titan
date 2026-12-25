/**
 * Titan Farm buildings: bought once each with credits, in any order. Every one
 * raises the idle pay of the ripe crops (./farm-idle) by a percent, and the
 * percents add up. The daily idle limit and the weekly farm limit stay the
 * same, so a building fills the day's pay sooner and never lifts it. Shared by
 * the server (which decides) and the web. Zod free.
 */
import type { IdlePay } from "./farm-idle";

/** Every building, cheapest first. */
export const FARM_BUILDING_IDS = [
	"sprinklers",
	"greenhouse",
	"shed",
	"silo",
] as const;
export type FarmBuildingId = (typeof FARM_BUILDING_IDS)[number];

export interface FarmBuilding {
	blurb: string;
	/** Percent it adds to idle credits and idle XP. */
	boost: IdlePay;
	id: FarmBuildingId;
	name: string;
	priceCents: number;
}

export const FARM_BUILDINGS: readonly FarmBuilding[] = [
	{
		blurb: "Four spigots behind the beds that never stop dripping.",
		boost: { cents: 0, xp: 50 },
		id: "sprinklers",
		name: "Sprinklers",
		priceCents: 2500,
	},
	{
		blurb: "Glass walls and a warm bench for the plants that sell.",
		boost: { cents: 50, xp: 0 },
		id: "greenhouse",
		name: "Greenhouse",
		priceCents: 5000,
	},
	{
		blurb: "An Engineer's Dispenser under a tin roof. It hums at night.",
		boost: { cents: 25, xp: 25 },
		id: "shed",
		name: "Dispenser Shed",
		priceCents: 7500,
	},
	{
		blurb: "Room for more grain than anyone in Harvest will ever count.",
		boost: { cents: 25, xp: 25 },
		id: "silo",
		name: "Silo",
		priceCents: 10_000,
	},
];

export function farmBuilding(id: FarmBuildingId): FarmBuilding {
	const building = FARM_BUILDINGS.find((b) => b.id === id);
	if (!building) {
		throw new Error(`Unknown farm building: ${id}`);
	}
	return building;
}

/** The buildings in a stored list, cheapest first; ids nobody knows are
 * left out. */
export const ownedBuildings = (ids: readonly string[] = []): FarmBuildingId[] =>
	FARM_BUILDING_IDS.filter((id) => ids.includes(id));

/** The percent these buildings add together to idle credits and idle XP. */
export function buildingBoost(ids: readonly string[] = []): IdlePay {
	const boosts = ownedBuildings(ids).map((id) => farmBuilding(id).boost);
	return {
		cents: boosts.reduce((sum, boost) => sum + boost.cents, 0),
		xp: boosts.reduce((sum, boost) => sum + boost.xp, 0),
	};
}
