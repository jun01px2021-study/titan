// Custom taunts as shop items (#1696): dances made by the community that TF2
// does not have. One row per taunt: the item's `function` (`slug`), which is
// also its command in the game chat (`!floss`), its class, its author and the
// game file. No loadout slot: holding a copy is enough.
//
// The game's copy of this table is titan-cosmetics/custom_taunts_rows.sp; the
// test scripts/game/custom-taunts.test.ts keeps the two the same. A new taunt
// is a new row at the END of both: the row number gives the shop item its
// legacy id. Only an upload whose licence lets us use and change it may be
// added, with its author and licence here.
//
// Pure data: web, native and the server import this file.

/** The stored item type of a custom taunt. */
export const TAUNT_ITEM_TYPE = "Taunt";

/** Item names of custom taunts start with this. */
export const TAUNT_NAME_PREFIX = "Taunt: ";

export type TauntQuality = "Rare" | "Epic" | "Legendary";

export interface CustomTaunt {
	/** Who made the animation, as they sign it. */
	author: string;
	/** The class that can dance it, as the game writes it. */
	class: string;
	/** What the dance is, to follow "dance". */
	dance: string;
	/** The picture of the shop item, below the site's root. */
	image: string;
	licence: string;
	/** The class's body with the dance, on the servers and on FastDL. */
	model: string;
	/** The item's name after "Taunt: ". */
	name: string;
	quality: TauntQuality;
	/** The item's `function`, and its command after `!`. */
	slug: string;
	/** Where the author published it. */
	source: string;
}

export const TAUNTS: readonly CustomTaunt[] = [
	{
		author: "MEDIC is DEAD",
		class: "scout",
		dance: "the Floss: hips one way, arms the other",
		image: "art/items/floss.webp",
		licence: "CC BY 4.0",
		model: "models/titan/taunts/floss_scout_v4.mdl",
		name: "Floss",
		quality: "Epic",
		slug: "floss",
		source: "https://gamebanana.com/mods/388986",
	},
];

/** The functions the game knows: one slug per taunt. */
export const TAUNT_FUNCTION_FORMAT = new RegExp(
	`^(?:${TAUNTS.map((taunt) => taunt.slug).join("|")})$`
);
