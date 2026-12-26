// The trail every new player earns with the First steps contract
// (titantf/titan#2089, ../challenges/first-steps-pack.ts). Its look is one that
// every game server and player already has, so it shows the moment it is
// equipped. It stays with its player: never sold, given or traded.
import { type CatalogItemDef, ensureReleasedItems } from "./released-items";

/** Clear of the prizes of The Hunt (14700 on). Never reuse it. */
export const FIRST_STEPS_TRAIL_ID = 14_800;

export const FIRST_STEPS_TRAIL: CatalogItemDef = {
	description:
		"Your first steps on Titan, in every color. It follows you wherever you run. Only for players who finish the First steps contract.",
	function: "materials/Titan2/Content/Items/trail/rainbow.vmt",
	image: "images/items/trails/rainbow.png",
	legacyId: FIRST_STEPS_TRAIL_ID,
	locked: true,
	name: "Trail: First Steps",
	price: 0,
	quality: "Rare",
	type: "Trail",
};

/** Adds the trail when the catalog is missing it. */
export const ensureFirstStepsTrail = (): Promise<number> =>
	ensureReleasedItems([FIRST_STEPS_TRAIL]);
