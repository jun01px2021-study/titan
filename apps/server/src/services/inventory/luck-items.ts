// Struck by Lightning (#292), Team Criticals (#293), Lucky RTD (#278) and Cash
// Magnet (#269): in-game effects of titan-consumables (luck.sp), refunded when
// they cannot be delivered. The durations, the radius and the wait in the texts
// are the constants of that file. They go on sale with the rest of
// RELEASED_ITEMS (released-items.ts).
import type { ReleasedItemDef } from "./released-items";

export const STRUCK_BY_LIGHTNING_ID = 4960;
export const TEAM_CRITICALS_ID = 4961;
export const LUCKY_RTD_ID = 4962;
export const CASH_MAGNET_ID = 4963;

/** Struck by Lightning (#292), a joke priced with the Party Popper. */
export const STRUCK_BY_LIGHTNING: ReleasedItemDef = {
	description:
		"A bolt of lightning comes down from the sky and kills you. Everyone sees it, hears it and reads about it in chat. That is all it does. Only on normal servers and in MvM; refused and not spent anywhere else or while you are dead.",
	function: "Item_StruckByLightning",
	image: "art/items/struck-by-lightning.webp",
	legacyId: STRUCK_BY_LIGHTNING_ID,
	name: "Struck by Lightning",
	price: 2999,
	quality: "Uncommon",
	type: "Consumable",
};

/** Team Criticals (#293), priced with the Medal Shower. */
export const TEAM_CRITICALS: ReleasedItemDef = {
	description:
		"Every living player of your team, you included, gets critical hits for 10 seconds. They end early on death or when the round ends. One Team Criticals per minute on each server. Not in boss modes, MvM, Attack on Teufort or Dodgeball; refused and not spent there, while you are dead or while that minute runs.",
	function: "Item_TeamCriticals",
	image: "art/items/team-criticals.webp",
	legacyId: TEAM_CRITICALS_ID,
	name: "Team Criticals",
	price: 3999,
	quality: "Rare",
	type: "Consumable",
};

/** Lucky RTD (#278), priced with Change Class. */
export const LUCKY_RTD: ReleasedItemDef = {
	description:
		"Rolls the dice for you with only the good RTD effects that fit your class. If you are already in a roll, the item comes back to you. Only on servers that run RTD, like the Pocket RTD; refused and not spent anywhere else, in boss modes or while you are dead.",
	function: "Item_LuckyRTD",
	image: "art/items/lucky-rtd.webp",
	legacyId: LUCKY_RTD_ID,
	name: "Lucky RTD",
	price: 3999,
	quality: "Rare",
	type: "Consumable",
};

/** Cash Magnet (#269), priced with the Medal Shower. */
export const CASH_MAGNET: ReleasedItemDef = {
	description:
		"For 30 seconds, loot on the floor around you flies to you: gems, XP badges, XP vials, gold and crumpkins you can see within 600 units. It counts as normal loot, with the normal limits. Loot you have to hold [RELOAD] for stays put. Ends when you die or the round ends. Not in boss modes, MvM, Attack on Teufort or Dodgeball; refused and not spent there, while you are dead or while one is still running.",
	function: "Item_CashMagnet",
	image: "art/items/cash-magnet.webp",
	legacyId: CASH_MAGNET_ID,
	name: "Cash Magnet",
	price: 3999,
	quality: "Rare",
	type: "Consumable",
};

export const LUCK_ITEMS: readonly ReleasedItemDef[] = [
	STRUCK_BY_LIGHTNING,
	TEAM_CRITICALS,
	LUCKY_RTD,
	CASH_MAGNET,
];
