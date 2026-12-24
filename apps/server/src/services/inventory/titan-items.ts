// Armageddon (#267), Royal Titan and Mega Hulk (#286): in-game effects of
// titan-consumables (armageddon.sp with nuke.sp, colossus.sp with giant.sp),
// refunded when they cannot be delivered. The numbers in the texts are the
// constants of those files; the 30 minutes are the Nuke's server cooldown.
import type { ReleasedItemDef } from "./released-items";

export const ARMAGEDDON_ID = 4976;
export const ROYAL_TITAN_ID = 4977;
export const MEGA_HULK_ID = 4978;

/** Armageddon (#267), the map-wide Nuke, priced half above it. */
export const ARMAGEDDON: ReleasedItemDef = {
	description:
		"The Nuke for the whole map. Six seconds after you launch it, it hits every enemy player, building and boss on the map, wherever they are. An ÜberCharge still protects. The place you aimed at stays radioactive for 10 seconds, twice as far and twice as strong as after a Nuke. You and your team are safe unless friendly fire is on. Shares its 30 minute wait on each server with the Nuke and the Dud Nuke. Works where the Nuke works: not in boss modes, Prop Hunt, Deathrun or Slender Fortress; refused and not spent there, while no round is running or while that wait runs.",
	function: "Item_Armageddon",
	image: "art/items/armageddon.webp",
	legacyId: ARMAGEDDON_ID,
	name: "Armageddon",
	price: 14_999_900,
	quality: "Corrupted",
	type: "Consumable",
};

/** Royal Titan (#286), priced with the MvM Cash Trolley. */
export const ROYAL_TITAN: ReleasedItemDef = {
	description:
		"You become a golden giant with 10,000 health for 45 seconds. You are slower, nothing can heal you, and a backstab still kills you. Ends early when you die, change team or the round ends. One every 2 minutes on each server. Needs room to grow. Normal servers and MvM, not in Dodgeball, boss modes, Prop Hunt, Deathrun or Slender Fortress; refused and not spent there, while you are dead or already another size, when your own health is already that high or while those 2 minutes run.",
	function: "Item_RoyalTitan",
	image: "art/items/royal-titan.webp",
	legacyId: ROYAL_TITAN_ID,
	name: "Royal Titan",
	price: 34_999,
	quality: "Legendary",
	type: "Consumable",
};

/** Mega Hulk (#286), priced with the boss eggs. One until death since #1906 (mega-hulk-text.ts). */
export const MEGA_HULK: ReleasedItemDef = {
	description:
		"You become a huge green giant with 100,000 health, up to 200,000 on the x1000 servers, until you die. You shoot, reload and swing more than twice as fast, hit twice as hard and move at almost full speed. Nothing can heal you, and a backstab still kills you. A respawn, another team, leaving or a map change ends it too. One Mega Hulk at a time on each server, and the next one 10 minutes after he is gone. Needs a lot of room to grow. Normal servers and MvM, not in Dodgeball, boss modes, Prop Hunt, Deathrun or Slender Fortress; refused and not spent there, while you are dead or already another size, when your own health is already that high, while there is a Mega Hulk or while those 10 minutes run.",
	function: "Item_MegaHulk",
	image: "art/items/mega-hulk.webp",
	legacyId: MEGA_HULK_ID,
	name: "Mega Hulk",
	price: 666_600,
	quality: "Exotic",
	type: "Consumable",
};

export const TITAN_ITEMS: readonly ReleasedItemDef[] = [
	ARMAGEDDON,
	ROYAL_TITAN,
	MEGA_HULK,
];
