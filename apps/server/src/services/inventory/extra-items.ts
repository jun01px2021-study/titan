// The newer items of #935 that titan-consumables extras.sp delivers: the Duck
// Rain, Moon Boots, the Buddy Bond and the Fireworks Finale. The game server
// delivers them after the API confirms the use, so an undelivered one is
// refunded. They go on sale with the rest of RELEASED_ITEMS (released-items.ts).
// The XP of the Buddy Bond: services/game/store/buddy.ts.
// The Kill Feed Glow and the Haunt Ticket last for one map and are only for show.
// So is the Mini Monoculus, a pet on loan.
import type { ReleasedItemDef } from "./released-items";

export const DUCK_RAIN_ID = 5060;
export const MOON_BOOTS_ID = 5061;
export const BUDDY_BOND_ID = 5062;
export const FIREWORKS_FINALE_ID = 5063;
export const KILL_FEED_GLOW_ID = 5064;
export const HAUNT_TICKET_ID = 5065;
export const MINI_MONOCULUS_ID = 5066;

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

/** Buddy Bond: +25% XP near one teammate, for the user and that teammate. */
export const BUDDY_BOND: ReleasedItemDef = {
	description:
		"Pick a teammate. Until the map ends you both earn 25% more XP while you are alive and within 1000 units of each other. It ends early if one of you leaves the server, and you can be in one Buddy Bond at a time. Refused and not spent while you are in one, when no teammate can be picked, and in MvM, boss modes, Prop Hunt, Deathrun, Slender and Dodgeball.",
	function: "Item_BuddyBond",
	image: "art/items/buddy-bond.webp",
	legacyId: BUDDY_BOND_ID,
	name: "Buddy Bond",
	price: 4999,
	quality: "Rare",
	type: "Consumable",
};

/** Fireworks Finale: fireworks over the user at the next round end. */
export const FIREWORKS_FINALE: ReleasedItemDef = {
	description:
		"When the round ends, fireworks go up from where you stand, or from where you died, while the Round End Music plays. They hurt nobody. They are lost if you leave the server or the map changes before the round ends. Refused and not spent while you already have some ready, and in MvM, boss modes, Prop Hunt, Deathrun, Slender and Dodgeball.",
	function: "Item_FireworksFinale",
	image: "art/items/fireworks-finale.webp",
	legacyId: FIREWORKS_FINALE_ID,
	name: "Fireworks Finale",
	price: 2999,
	quality: "Uncommon",
	type: "Consumable",
};

/** Kill Feed Glow: an icon and a few words on the user's kill feed lines. */
export const KILL_FEED_GLOW: ReleasedItemDef = {
	description:
		"Pick one of six looks. Until the map ends your kills show its icon in the kill feed for everyone, in place of the weapon, and its words after your name. When a teammate helped, their name stays there and only the icon changes. Kills on a legend, and your kills while you are a boss, keep their own line. It is lost if you leave the server. Refused and not spent while you already have one on, and in MvM, boss modes, Prop Hunt, Deathrun, Slender and Dodgeball.",
	function: "Item_KillFeedGlow",
	image: "art/items/kill-feed-glow.webp",
	legacyId: KILL_FEED_GLOW_ID,
	name: "Kill Feed Glow",
	price: 2999,
	quality: "Uncommon",
	type: "Consumable",
};

/** Haunt Ticket: a ghost where the user died, while they wait to respawn. */
export const HAUNT_TICKET: ReleasedItemDef = {
	description:
		"Until the map ends your ghost floats where you died, with your name over it, for up to 30 seconds or until you respawn. Everyone can see it. It is only for show: you cannot steer it or look through it, it blocks nobody and it does not change your respawn. It is lost if you leave the server. Refused and not spent while you already have one on, and in MvM, boss modes, Prop Hunt, Deathrun, Slender and Dodgeball.",
	function: "Item_HauntTicket",
	image: "art/items/haunt-ticket.webp",
	legacyId: HAUNT_TICKET_ID,
	name: "Haunt Ticket",
	price: 3999,
	quality: "Rare",
	type: "Consumable",
};

/** Mini Monoculus: the Monoculus of the Titan+ pets, for one map. */
export const MINI_MONOCULUS: ReleasedItemDef = {
	description:
		"A small Monoculus follows you until the map ends. It is only for show: it does no damage and nobody can hit it. It takes the place of your own pet, which is back on the next map. It is lost if you leave the server. Refused and not spent while you already have one, and in MvM, boss modes, Prop Hunt, Deathrun, Slender and Dodgeball.",
	function: "Item_MiniMonoculus",
	image: "art/items/mini-monoculus.webp",
	legacyId: MINI_MONOCULUS_ID,
	name: "Mini Monoculus",
	price: 3999,
	quality: "Rare",
	type: "Consumable",
};

/** All of them in id order. */
export const EXTRA_ITEMS: ReleasedItemDef[] = [
	DUCK_RAIN,
	MOON_BOOTS,
	BUDDY_BOND,
	FIREWORKS_FINALE,
	KILL_FEED_GLOW,
	HAUNT_TICKET,
	MINI_MONOCULUS,
];
