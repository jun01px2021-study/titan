// Royale Emote and Royale Emote Shuffle (#287): in-game effects of
// titan-consumables (royaleemote.sp), refunded when they cannot be delivered.
// The effects a player can pick are in include/titan/royale-emote.inc.
import type { ReleasedItemDef } from "./released-items";

export const ROYALE_EMOTE_ID = 4993;
export const ROYALE_EMOTE_MYTHIC_ID = 4994;

const HOW_IT_WORKS =
	"It stays until you leave or the map changes, also after you die or a new round starts, and takes the place of an emote's own Unusual effect. You need an emote to show it. Players who turned particle effects off do not see it. Using another one with a different effect replaces the first. Not in boss modes, Slender Fortress, Prop Hunt or Deathrun; refused and not spent there or while you are dead.";

/** Royale Emote (#287), looks only: twice an Epic item, well below the Legendary MvM Cash Trolley. */
export const ROYALE_EMOTE: ReleasedItemDef = {
	description: `Pick one of 12 particle effects, such as flames, snow or butterflies, and every emote you use has it around it. ${HOW_IT_WORKS}`,
	function: "Item_RoyaleEmote",
	image: "art/items/royale-emote.webp",
	legacyId: ROYALE_EMOTE_ID,
	name: "Royale Emote",
	price: 14_999,
	quality: "Legendary",
	type: "Consumable",
};

/** The Mythic one, only found: price 0 keeps an item out of the shop. */
export const ROYALE_EMOTE_MYTHIC: ReleasedItemDef = {
	description: `Pick Random and each emote you use has a new particle effect around it. Or pick one of the 12 effects of the Royale Emote for all of them. ${HOW_IT_WORKS}`,
	function: "Item_RoyaleEmoteMythic",
	image: "art/items/royale-emote-mythic.webp",
	legacyId: ROYALE_EMOTE_MYTHIC_ID,
	name: "Royale Emote Shuffle",
	price: 0,
	quality: "Mythic",
	type: "Consumable",
};

export const ROYALE_ITEMS: readonly ReleasedItemDef[] = [
	ROYALE_EMOTE,
	ROYALE_EMOTE_MYTHIC,
];
