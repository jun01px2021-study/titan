// The newer items of #935 that titan-consumables extras.sp delivers: the Duck
// Rain and Moon Boots. The game server delivers them after the API confirms the
// use, so an undelivered one is refunded. They go on sale with the rest of
// RELEASED_ITEMS (released-items.ts).
import type { ReleasedItemDef } from "./released-items";

export const DUCK_RAIN_ID = 5060;
export const MOON_BOOTS_ID = 5061;

/** Duck Rain: 24 XP badges that look like ducks, over the whole map. */
export const DUCK_RAIN: ReleasedItemDef = {
	description:
		"Makes it rain ducks all over the map for 30 seconds. Every duck gives a little XP to the player who picks it up, and anyone can. Ducks count toward your hourly XP badges. Refused and not spent while it already rains, for 5 minutes after the last one, and in MvM, boss modes, Prop Hunt, Deathrun, Slender and Dodgeball.",
	function: "Item_DuckRain",
	image: "art/items/duck-rain.webp",
	legacyId: DUCK_RAIN_ID,
	name: "Duck Rain",
	price: 3999,
	quality: "Rare",
	type: "Consumable",
};

/** Moon Boots: low gravity that walks with the user. */
export const MOON_BOOTS: ReleasedItemDef = {
	description:
		"For 60 seconds there is low gravity around you: everyone close to you, teammates and enemies, jumps higher and falls slower. The area moves with you, and a ring on the ground shows it. It ends when you die. Refused and not spent while somebody else wears them, for 2 minutes after the last use, while an Anomaly is up, and in MvM, boss modes, Prop Hunt, Deathrun, Slender and Dodgeball.",
	function: "Item_MoonBoots",
	image: "art/items/moon-boots.webp",
	legacyId: MOON_BOOTS_ID,
	name: "Moon Boots",
	price: 3999,
	quality: "Rare",
	type: "Consumable",
};

/** All of them in id order. */
export const EXTRA_ITEMS: ReleasedItemDef[] = [DUCK_RAIN, MOON_BOOTS];
