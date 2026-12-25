// The Crumpkin Patch (#891): crit pumpkins around the user all year, an in-game
// effect of titan-consumables (crumpkin.sp), refunded when none could land. The
// numbers in the text are those of that file and its settings.
import type { ReleasedItemDef } from "./released-items";

export const CRUMPKIN_PATCH_ID = 4999;

/** Priced with the Medal Shower. */
export const CRUMPKIN_PATCH: ReleasedItemDef = {
	description:
		"Throws 3 to 5 crumpkins, the pumpkins of Halloween, on the ground around you, any time of year. Whoever grabs one, friend or enemy, gets crits for about 3 seconds. They disappear after 30 seconds. One use every 5 minutes and 3 on each map for the whole server. Needs at least 2 players on the teams, without bots. Not in boss modes, MvM, Attack on Teufort or Dodgeball; refused and not spent there, while no round is running, while you are dead or while those 5 minutes run.",
	function: "Item_CrumpkinPatch",
	image: "art/items/crumpkin-patch.webp",
	legacyId: CRUMPKIN_PATCH_ID,
	name: "Crumpkin Patch",
	price: 3999,
	quality: "Rare",
	type: "Consumable",
};
