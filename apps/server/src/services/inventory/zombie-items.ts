// The zombie consumables: Zombie Horde Egg (#887) and Grave Surprise (#1252).
// They go on sale with the rest of RELEASED_ITEMS (released-items.ts).
import type { ReleasedItemDef } from "./released-items";

/** Zombie Horde Egg (#887): priced and dropped (Basket of Eggs) with the other eggs. */
export const ZOMBIE_HORDE_EGG: ReleasedItemDef = {
	description:
		"Raises 3 to 5 zombies where you stand. They fight the other team for one minute, or until the round ends. One horde per player at a time, with a short wait on the server between eggs. Needs a map zombies can walk on. Works on normal servers and in MvM, not in Dodgeball or boss modes.",
	function: "Item_ZombieHordeEgg",
	image: "art/items/zombie-horde-egg.webp",
	legacyId: 5073,
	name: "Zombie Horde Egg",
	price: 666_600,
	quality: "Exotic",
	type: "Consumable",
};

/**
 * Grave Surprise (#1252): armed on use, spent on the owner's next death
 * (titan-consumables/nextdeath.sp, like the Call of Sentry).
 */
export const GRAVE_SURPRISE: ReleasedItemDef = {
	description:
		"Arm it while you are alive. The next time you die in a running round, 3 zombies rise where you fell, or at the nearest safe spot, and fight the other team for 30 seconds. It is spent only then: if you leave or the map changes, it stays yours. One armed at a time. Works on normal servers and in MvM, not in Dodgeball or boss modes.",
	function: "Item_GraveSurprise",
	image: "art/items/grave-surprise.webp",
	legacyId: 5074,
	name: "Grave Surprise",
	price: 7999,
	quality: "Epic",
	type: "Consumable",
};
