// The Conga Line (#1244): a stock conga taunt the whole server can join
// (titan-consumables/conga.sp). Looks, sounds and a little capped XP only, so
// it is priced with the Hot Potato. It goes on sale with the rest of
// RELEASED_ITEMS (released-items.ts).
import type { ReleasedItemDef } from "./released-items";

export const CONGA_LINE_ID = 4110;

export const CONGA_LINE: ReleasedItemDef = {
	description:
		"Start a conga line! You start to dance the Conga, and for 20 seconds anyone alive can join with !conga. Once 5 players dance at the same time, everyone in the line gets a burst of confetti and a little XP. Refused and not spent while another line is going, when one was used recently or when you cannot taunt. Not usable in MvM, Attack on Teufort or Dodgeball.",
	function: "Item_CongaLine",
	image: "art/items/conga-line.webp",
	legacyId: CONGA_LINE_ID,
	name: "Conga Line",
	price: 3999,
	quality: "Rare",
	type: "Consumable",
};
