// Spin the Wheel (#291), Royal Delivery (#285), Loot Radar (#281) and Emote
// Enlarger (#275): in-game effects of titan-consumables (spinwheel.sp and
// spectacle.sp), refunded when they cannot be delivered. The durations and waits
// in the texts are the constants of those files. Royal Delivery gives random
// items, so no shop sells it (random-items.ts, #1770): it is a reward for
// challenges, events and contracts, and its price is only its value.
import type { ReleasedItemDef } from "./released-items";

export const SPIN_THE_WHEEL_ID = 4972;
export const ROYAL_DELIVERY_ID = 4973;
export const LOOT_RADAR_ID = 4974;
export const EMOTE_ENLARGER_ID = 4975;

/** Spin the Wheel (#291), an effect for the whole server at the Epic price. */
export const SPIN_THE_WHEEL: ReleasedItemDef = {
	description:
		"The Wheel of Fate appears in front of you and spins. After about 7 seconds everyone on the server gets the same random effect for up to 15 seconds: an ÜberCharge, crits, speed, high jumps, a big or a small head, low gravity or a dance, and sometimes something bad like fire or Jarate rain. One spin every 5 minutes on each server. Not in boss modes, MvM, Attack on Teufort or Dodgeball; refused and not spent there, on maps with a wheel of their own, while you are dead or while those 5 minutes run.",
	function: "Item_SpinTheWheel",
	image: "art/items/spin-the-wheel.webp",
	legacyId: SPIN_THE_WHEEL_ID,
	name: "Spin the Wheel",
	price: 7999,
	quality: "Epic",
	type: "Consumable",
};

/** Royal Delivery (#285), a reward: givesRandomItem keeps it out of every shop. */
export const ROYAL_DELIVERY: ReleasedItemDef = {
	description:
		"Fires a flare into the sky and calls in a supply drop where you stand. It lands 4 seconds later and anyone can shoot it open for its normal loot. You need open sky above you, outside spawn rooms. Only given as a reward, never sold. One every 5 minutes on each server. Not in boss modes, MvM, Attack on Teufort or Dodgeball; refused and not spent there, while a supply drop is on the map, while you are dead or while those 5 minutes run.",
	function: "Item_RoyalDelivery",
	image: "art/items/royal-delivery.webp",
	legacyId: ROYAL_DELIVERY_ID,
	name: "Royal Delivery",
	price: 7999,
	quality: "Epic",
	type: "Consumable",
};

/** Loot Radar (#281), priced with the Cash Magnet. */
export const LOOT_RADAR: ReleasedItemDef = {
	description:
		"For 10 seconds you see every pickup on the map glow through walls: gems, XP badges, XP vials, gold, fragments, supply drops and more. Only you see the glow. Oddities stay hidden. Ends when you die or the round ends. Not in boss modes, MvM, Attack on Teufort or Dodgeball; refused and not spent there, while you are dead or while one is still running.",
	function: "Item_LootRadar",
	image: "art/items/loot-radar.webp",
	legacyId: LOOT_RADAR_ID,
	name: "Loot Radar",
	price: 3999,
	quality: "Rare",
	type: "Consumable",
};

/** Emote Enlarger (#275), looks only, priced with the Party Popper. */
export const EMOTE_ENLARGER: ReleasedItemDef = {
	description:
		"Your emotes show twice as large above your head for 10 minutes. Works with every emote you use, and goes on after you die or the round ends. Ends early when you leave or the map changes. Not in boss modes, Prop Hunt or Deathrun; refused and not spent there, while you are dead or while one is still running.",
	function: "Item_EmoteEnlarger",
	image: "art/items/emote-enlarger.webp",
	legacyId: EMOTE_ENLARGER_ID,
	name: "Emote Enlarger",
	price: 2999,
	quality: "Uncommon",
	type: "Consumable",
};

export const WORLD_ITEMS: readonly ReleasedItemDef[] = [
	SPIN_THE_WHEEL,
	ROYAL_DELIVERY,
	LOOT_RADAR,
	EMOTE_ENLARGER,
];
