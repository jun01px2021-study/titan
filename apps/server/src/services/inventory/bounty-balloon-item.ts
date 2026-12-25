// Bounty Balloon (#1247): a balloon on a random enemy, bonus XP for whoever pops
// it (titan-consumables/balloon.sp). XP only, so it is priced with the Hot
// Potato. It goes on sale with the rest of RELEASED_ITEMS (released-items.ts).
import type { ReleasedItemDef } from "./released-items";

export const BOUNTY_BALLOON_ID = 4113;

export const BOUNTY_BALLOON: ReleasedItemDef = {
	description:
		"Ties a balloon to a random enemy for 45 seconds. Whoever kills them pops it for bonus XP. If nobody does, they keep the XP. Not usable in MvM, Attack on Teufort or Dodgeball.",
	function: "Item_BountyBalloon",
	image: "art/items/bounty-balloon.webp",
	legacyId: BOUNTY_BALLOON_ID,
	name: "Bounty Balloon",
	price: 3999,
	quality: "Rare",
	type: "Consumable",
};
