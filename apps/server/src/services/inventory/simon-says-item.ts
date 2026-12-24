// Simon Says (#1245): a game of "Titan.TF says" for everyone alive. The game
// server runs it after the consume (titan-consumables simon.sp starts the game of
// titan-missions sidequest-simon.sp), so an undelivered one is refunded. The
// reward is that of an easy team contract, paid by `teamcontracts.complete`.
import type { ReleasedItemDef } from "./released-items";

export const SIMON_SAYS_ID = 4997;

export const SIMON_SAYS: ReleasedItemDef = {
	description:
		'Starts a game of "Titan.TF says" for everyone alive on both teams. Taunt, crouch, jump or pull out your melee weapon, but only when the call starts with "Titan.TF says". Get through all 6 calls for XP and confetti. A wrong move only puts you out of that game. It counts as one of the 4 team contracts you can be paid for in an hour. One every 5 minutes on each server. Refused and not spent during another team contract, a vote or a boss fight, while the round is not on, or with fewer than 2 active players. Not usable in MvM, Attack on Teufort or Dodgeball.',
	function: "Item_SimonSays",
	image: "art/items/simon-says.webp",
	legacyId: SIMON_SAYS_ID,
	name: "Simon Says",
	price: 3999,
	quality: "Rare",
	type: "Consumable",
};
