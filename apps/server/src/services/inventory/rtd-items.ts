// The server-wide RTD shop items (#1340, #1382): each one hits every living
// player at once. They are priced with the Nuke and the Thanos Snap, and share
// one server cooldown (titan_consumables_rtdall_cooldown). They go on sale with
// the rest of RELEASED_ITEMS (released-items.ts).
import type { ReleasedItemDef } from "./released-items";

export const CHAOS_RTD_ID = 4008;
export const SAME_RTD_ID = 4017;
export const NECRO_SMASH_ALL_ID = 4018;
/** The Grand Finale (#1382) takes the next free id after Giant Yourself. */
export const GRAND_FINALE_ID = 4020;

/** Chaos RTD (#1340): every player rolls a different RTD perk. */
export const CHAOS_RTD: ReleasedItemDef = {
	description:
		"Every living player on the server rolls the dice at once, each with a different random RTD effect (someone already in a roll keeps theirs). Called out to the whole server, then a 30 minute wait on that server before anyone can use a Chaos RTD, Same RTD, Necro Smash Everyone or Grand Finale again. Only on servers that run RTD (the x1000 servers); refused and not spent anywhere else, in boss modes or while that wait runs.",
	function: "Item_ChaosRTD",
	image: "art/items/chaos-rtd.webp",
	legacyId: CHAOS_RTD_ID,
	name: "Chaos RTD",
	price: 9_999_900,
	quality: "Corrupted",
	type: "Consumable",
};

/** Same RTD (#1340): every player gets the same RTD perk. */
export const SAME_RTD: ReleasedItemDef = {
	description:
		"Every living player on the server gets the same random RTD effect at once (someone already in a roll keeps theirs). Called out to the whole server, then a 30 minute wait on that server before anyone can use a Chaos RTD, Same RTD, Necro Smash Everyone or Grand Finale again. Only on servers that run RTD (the x1000 servers); refused and not spent anywhere else, in boss modes or while that wait runs.",
	function: "Item_SameRTD",
	image: "art/items/same-rtd.webp",
	legacyId: SAME_RTD_ID,
	name: "Same RTD",
	price: 9_999_900,
	quality: "Corrupted",
	type: "Consumable",
};

/** Necro Smash Everyone (#1340): RTD's Necro Mash on every player. */
export const NECRO_SMASH_ALL: ReleasedItemDef = {
	description:
		"Brings RTD's Necro Mash down on every living player on the server at once: anyone caught in a smash dies, friend or foe, you included. Called out to the whole server, then a 30 minute wait on that server before anyone can use a Chaos RTD, Same RTD, Necro Smash Everyone or Grand Finale again. Only on servers that run RTD (the x1000 servers); refused and not spent anywhere else, in boss modes or while that wait runs.",
	function: "Item_NecroSmashAll",
	image: "art/items/necro-smash-everyone.webp",
	legacyId: NECRO_SMASH_ALL_ID,
	name: "Necro Smash Everyone",
	price: 9_999_900,
	quality: "Corrupted",
	type: "Consumable",
};

/** Grand Finale (#1382): RTD's Firework perk on every player at once, on the server-wide RTD path. */
export const GRAND_FINALE: ReleasedItemDef = {
	description:
		"Every living player on both teams gets RTD's Fireworks at once: launched high into the air in a rainbow trail and set alight, with the whole server told who launched the Grand Finale (someone already in a roll keeps theirs). Once per map on each server, and it shares the 30 minute wait on that server with Chaos RTD, Same RTD and Necro Smash Everyone. Only on servers that run RTD (the x1000 servers); refused and not spent anywhere else, in boss modes, during setup, between MvM waves, once the map had its finale or while that wait runs.",
	function: "Item_GrandFinale",
	image: "art/items/grand-finale.webp",
	legacyId: GRAND_FINALE_ID,
	name: "Grand Finale",
	price: 9_999_900,
	quality: "Corrupted",
	type: "Consumable",
};
