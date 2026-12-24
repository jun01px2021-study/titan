// Three tricks from the shop: the Mirror (#280), the Black Hole (#273) and the
// Time Controller (#294). The game server delivers them after the API confirms
// the use (titan-consumables trick.sp), so an undelivered one is refunded. They
// go on sale with the rest of RELEASED_ITEMS (released-items.ts).
import type { ReleasedItemDef } from "./released-items";

export const MIRROR_ID = 4990;
export const BLACK_HOLE_ID = 4991;
export const TIME_CONTROLLER_ID = 4992;

/** Mirror (#280): the first killing blow kills the attacker instead. */
export const MIRROR: ReleasedItemDef = {
	description:
		"For 10 seconds the first enemy player who would kill you dies instead, and you keep the health you had. It turns one killing blow and then breaks, also a backstab, a headshot, a rocket or a sentry gun. Weaker hits still hurt. If the attacker is already dead or cannot be hurt, you still survive the blow. It does not help against the map, bosses, tanks, giants or legends, and a blow turned by one Mirror is never turned by another. It is gone after 10 seconds, or when you die or the round ends. Refused and not spent while your last Mirror is still up or while you are a giant or a legend, and in boss modes, Prop Hunt, Deathrun, Slender and Dodgeball.",
	function: "Item_Mirror",
	image: "art/items/mirror.webp",
	legacyId: MIRROR_ID,
	name: "Mirror",
	price: 7999,
	quality: "Epic",
	type: "Consumable",
};

/** Black Hole (#273): pulls the enemies around a spot together. */
export const BLACK_HOLE: ReleasedItemDef = {
	description:
		"Opens a black hole over the ground you aim at for 4 seconds. It pulls every enemy it can see inside the ring toward its middle and does up to 80 damage to those it holds. Walls stop it, and your own team is safe. It leaves out cloaked and disguised players, players who cannot be hurt or are in a spawn room, giants and legends. It closes early if you die or change team. Refused and not spent when you aim at the sky, too far away, into a spawn room or next to a deadly pit, for two minutes after anyone on the server used one, and in boss modes, Prop Hunt, Deathrun, Slender and Dodgeball.",
	function: "Item_BlackHole",
	image: "art/items/black-hole.webp",
	legacyId: BLACK_HOLE_ID,
	name: "Black Hole",
	price: 7999,
	quality: "Epic",
	type: "Consumable",
};

/** Time Controller (#294): the user goes a few seconds back in time. */
export const TIME_CONTROLLER: ReleasedItemDef = {
	description:
		"Takes you, and only you, 5 seconds back in time: to where you stood, where you looked, and the health and ammo you had. Health and ammo you have more of now are kept, and overheal does not come back. Refused and not spent in the first seconds after a spawn, a class change or a teleport, while you carry the intelligence, taunt or phase away, when something blocks the place you were in, and in boss modes, Prop Hunt, Deathrun, Slender and Dodgeball.",
	function: "Item_TimeController",
	image: "art/items/time-controller.webp",
	legacyId: TIME_CONTROLLER_ID,
	name: "Time Controller",
	price: 3999,
	quality: "Rare",
	type: "Consumable",
};

/** The three items in id order. */
export const TRICK_ITEMS: ReleasedItemDef[] = [
	MIRROR,
	BLACK_HOLE,
	TIME_CONTROLLER,
];
