// Backblings (#332): things players wear on their back in game. Every model is
// one of TF2's own, so players download nothing. The item's `function` is the
// `slug` of a row here.
//
// The game's copy of these rows, with the place on the back, is
// titan-effects/backbling.sp; the test scripts/game/backbling.test.ts keeps the
// two the same. A new backbling is a new row at the END of both: the row number
// gives the shop item its legacy id.
//
// Pure data: web, native and the server import this file.

/** The stored item type; the names of its items start with it. */
export const BACKBLING_ITEM_TYPE = "Backbling";

/** Its loadout slot (next free id after the voice line messages, 89 to 96). */
export const BACKBLING_SLOT_ID = 97;

export type BackblingQuality =
	| "Common"
	| "Uncommon"
	| "Rare"
	| "Epic"
	| "Legendary";

export interface Backbling {
	/** The game file. */
	model: string;
	/** The item's name after its type. */
	name: string;
	quality: BackblingQuality;
	/** The item's `function`. */
	slug: string;
}

type Row = readonly [
	slug: string,
	name: string,
	quality: BackblingQuality,
	model: string,
];

const ROWS: readonly Row[] = [
	[
		"traffic_cone",
		"Traffic Cone",
		"Common",
		"models/props_gameplay/orange_cone001.mdl",
	],
	["bucket", "Metal Bucket", "Common", "models/props_2fort/metalbucket001.mdl"],
	["milk_jug", "Milk Jug", "Common", "models/props_2fort/milkjug001.mdl"],
	[
		"wall_clock",
		"Wall Clock",
		"Uncommon",
		"models/props_spytech/wall_clock.mdl",
	],
	["oil_drum", "Oil Drum", "Uncommon", "models/props_2fort/oildrum.mdl"],
	["lantern", "Lantern", "Rare", "models/props_2fort/lantern001_off.mdl"],
	[
		"jack_o_lantern",
		"Jack-o'-lantern",
		"Rare",
		"models/props_halloween/jackolantern_01.mdl",
	],
	[
		"gargoyle",
		"Gargoyle",
		"Epic",
		"models/props_halloween/gargoyle_backpack.mdl",
	],
	[
		"great_sword",
		"Great Sword",
		"Legendary",
		"models/weapons/c_models/c_claymore/c_claymore.mdl",
	],
];

export const BACKBLINGS: readonly Backbling[] = ROWS.map(
	([slug, name, quality, model]) => ({ model, name, quality, slug })
);

/** Slug to name, for the list staff pick from. */
export const BACKBLING_NAMES: Record<string, string> = Object.fromEntries(
	BACKBLINGS.map(({ name, slug }) => [slug, name])
);

/** One of the slugs and nothing else: the game shows no other model. */
export const BACKBLING_FUNCTION_FORMAT = new RegExp(
	`^(?:${BACKBLINGS.map(({ slug }) => slug).join("|")})$`
);
