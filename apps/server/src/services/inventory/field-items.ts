// Shop items a player brings to the fight: the Shield (#289), the Launchpad
// (#277), Call of Sentry (#268) and Rise from the Dead (#284). The game server
// delivers them after the API confirms the use (titan-consumables fieldgear.sp,
// launchpad.sp and nextdeath.sp), so an undelivered one is refunded. They go on sale with
// the rest of RELEASED_ITEMS (released-items.ts).
import type { ReleasedItemDef } from "./released-items";

export const SHIELD_ID = 4964;
export const LAUNCHPAD_ID = 4965;
export const CALL_OF_SENTRY_ID = 4966;
export const RISE_FROM_THE_DEAD_ID = 4967;

/** Shield (#289): TF2's projectile shield in front of the user. */
export const SHIELD: ReleasedItemDef = {
	description:
		"Puts a see-through barrier in your team's colour in front of you for 10 seconds. It moves and turns with you, is wider than a doorway and taller than a player, and stops enemy bullets and projectiles from the front; you and your team shoot straight through it. It does not stop players or anything that comes from behind. It ends early if you die. Refused and not spent in boss modes, Prop Hunt, Deathrun, Slender and Dodgeball, or while another shield or rage effect is running on you.",
	function: "Item_Shield",
	image: "art/items/shield.webp",
	legacyId: SHIELD_ID,
	name: "Shield",
	price: 3999,
	quality: "Rare",
	type: "Consumable",
};

/** Launchpad (#277): a pad that throws everyone who steps on it up. */
export const LAUNCHPAD: ReleasedItemDef = {
	description:
		"Places a launchpad under your feet for 60 seconds. Anyone who steps on it, friend or foe, is thrown high into the air, several times higher than a jump, and takes no fall damage when they land from it. One pad per player at a time. Needs flat ground under an open sky or a high ceiling, outside the spawn rooms. Refused and not spent anywhere else, and in boss modes, Prop Hunt, Deathrun, Slender and Dodgeball.",
	function: "Item_Launchpad",
	image: "art/items/launchpad.webp",
	legacyId: LAUNCHPAD_ID,
	name: "Launchpad",
	price: 2999,
	quality: "Uncommon",
	type: "Consumable",
};

/** Call of Sentry (#268): a sentry where the user dies next. */
export const CALL_OF_SENTRY: ReleasedItemDef = {
	description:
		"Arm it while you are alive. The next time you die in a running round, a level 2 sentry gun for your team appears where you fell and fights for 60 seconds, or until it is destroyed; its kills are yours. It is spent only then: if you leave, the map changes, or you fall into a pit or die where a sentry cannot stand, it stays yours. One armed at a time, and it works together with Rise from the Dead. Refused and not spent in Arena, MvM, boss modes, Prop Hunt, Deathrun, Slender and Dodgeball.",
	function: "Item_CallOfSentry",
	image: "art/items/call-of-sentry.webp",
	legacyId: CALL_OF_SENTRY_ID,
	name: "Call of Sentry",
	price: 3999,
	quality: "Rare",
	type: "Consumable",
};

/** Rise from the Dead (#284): one respawn where the user dies next. */
export const RISE_FROM_THE_DEAD: ReleasedItemDef = {
	description:
		"Arm it while you are alive. The next time you die in a running round, you come straight back to life where you fell, once, instead of waiting for the respawn. If somebody blocks the spot you stand right beside it, or at your spawn when there is no room at all. It is spent only then: if you leave, the map changes or you fall into a pit, it stays yours. One armed at a time, and it works together with Call of Sentry. Refused and not spent in Arena, MvM, boss modes, Prop Hunt, Deathrun, Slender and Dodgeball.",
	function: "Item_RiseFromTheDead",
	image: "art/items/rise-from-the-dead.webp",
	legacyId: RISE_FROM_THE_DEAD_ID,
	name: "Rise from the Dead",
	price: 7999,
	quality: "Epic",
	type: "Consumable",
};

/** The four items in id order; RELEASED_ITEMS lists them after the Party Popper. */
export const FIELD_ITEMS: ReleasedItemDef[] = [
	SHIELD,
	LAUNCHPAD,
	CALL_OF_SENTRY,
	RISE_FROM_THE_DEAD,
];
