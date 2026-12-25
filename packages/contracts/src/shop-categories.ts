// The shop's categories (load_categories.php), "Any" first: the one list the
// website shop, the shop API and the in-game shop (`GET /api/game/v1/catalog`
// sends it to titan-store's Browse Shop, #1322) all read. Each entry is a
// stored item type; an item is in a category when its type is that entry,
// and players read the entry through `itemTypeName` (./item-type-names).
// Tools and Paint Cans are not here: they are in Consumable, as the
// sub-categories of ./consumable-kinds (#1829), and a new tool goes there.
// A new category is one new entry here and in one of SHOP_CATEGORY_GROUPS below: the site's chips, the API filter, the
// in-game shop and the in-game backpack (`GET /api/game/v1/item-categories`,
// #234) pick it up on their own. Its backpack commands, if any, are in
// ./item-type-menu.
import { PET_ITEM_TYPES, PETS_PUBLIC } from "./pets";
import { PET_TITLE_ITEM_TYPE } from "./pets/title-item";

export const SHOP_CATEGORIES = [
	"Any",
	"Miscellaneous",
	"Passive",
	"Consumable",
	"Battle Call",
	"Death Cry",
	"Medic Cry",
	"Name Tag",
	"Limited Name Tag",
	"Signature Name Tag",
	"Chat Dye",
	"Name Dye",
	"Ubercharge Reaction",
	"Taunt Reaction",
	"Charge Reaction",
	"Emote",
	"REM",
	"Trail",
	"Dispenser Theme",
	"Spawn Music",
	"Upgrade Station Music",
	// Played by typing its word in the game chat (./say-sounds, #1697).
	"Say Sound",
	// Play one of TF2's sounds when their owner joins or sprays
	// (./entrance-spray-sounds, #303, #306).
	"Entrance Theme",
	"Spray Sound",
	// What you hear when somebody mentions you (./mention-sounds, #2013).
	"Mention Sound",
	// TF2's own music, for everyone when a round starts and for the owner while
	// it runs (./round-music, #305).
	"Round Start Music",
	"Round Music",
	// A dance played with its command or !taunt (./taunts, #1696).
	"Taunt",
	"Weapon",
	"Trading Card",
	"Chest",
	"Battle Pass",
	"Badge",
	"Event Coin",
	"Trash",
	// Text item types (./item-effects).
	"Prefix Divider",
	"Hud Title",
	"Join Message",
	"Join Team Message",
	"Leave Message",
	"Death Card",
	"Spectator Tag",
	"Dead Tag",
	"Chat Bubble",
	"Gravestone Message",
	"Join Location",
	"Voice Line Message",
	// Worn next to the owner's name (./player-titles, #932).
	"Player Title",
	// Shown above the owner's Engineer buildings (./building-titles, #1346).
	"Building Title",
	// Shown above a pet of the owner (./pets/title-item, #1949).
	"Pet Title",
	// How a dead body looks in game (./death-ragdolls, #1485).
	"Death Ragdoll",
	// Shown over the owner's head while they are AFK (./afk-sprites, #1435).
	"AFK Sprite",
	// Worn on the back in game (./backblings, #332).
	"Backbling",
	// Worn by the owner's pet and buildings (./mini-hats, #1998).
	"Mini Hat",
	// What a pet hatches from and what it eats (./pets, #1608). Pets themselves
	// are never sold.
	"Pet Egg",
	"Pet Food",
	// Looks worn on the website: Flair and Wardrobe items (./site-items, #933).
	"Site Look",
	// A whole profile look in one item (./flair-themes, #1616).
	"Profile Theme",
	// A look of the whole website (./flair-site-themes, #1784).
	"Site Theme",
] as const;

export type ShopCategory = (typeof SHOP_CATEGORIES)[number];

/** The categories that hold items: every entry but "Any". */
export const SHOP_ITEM_CATEGORIES: readonly ShopCategory[] =
	SHOP_CATEGORIES.slice(1);

export interface ShopCategoryGroup {
	categories: readonly Exclude<ShopCategory, "Any">[];
	label: string;
}

/**
 * The categories in groups (#1972): the first page of the in-game Browse list,
 * and the headings of the website's full category list. Every category but
 * "Any" is in exactly one group (./shop-categories.test.ts), and the in-game
 * page has room for seven.
 */
export const SHOP_CATEGORY_GROUPS: readonly ShopCategoryGroup[] = [
	{
		categories: [
			"Say Sound",
			"Battle Call",
			"Medic Cry",
			"Death Cry",
			"Charge Reaction",
			"Ubercharge Reaction",
			"Taunt Reaction",
			"Spawn Music",
			"Upgrade Station Music",
			"Dispenser Theme",
			"Round Start Music",
			"Round Music",
			"REM",
			"Entrance Theme",
			"Spray Sound",
			"Mention Sound",
		],
		label: "Sounds and music",
	},
	{
		categories: [
			"Name Tag",
			"Limited Name Tag",
			"Signature Name Tag",
			"Name Dye",
			"Chat Dye",
			"Player Title",
			"Hud Title",
			"Building Title",
			"Pet Title",
			"Prefix Divider",
			"Chat Bubble",
			"Dead Tag",
			"Spectator Tag",
			"Join Message",
			"Join Team Message",
			"Join Location",
			"Leave Message",
			"Voice Line Message",
			"Death Card",
			"Gravestone Message",
		],
		label: "Names and chat",
	},
	{
		categories: [
			"Trail",
			"Emote",
			"Taunt",
			"Backbling",
			"Mini Hat",
			"AFK Sprite",
			"Death Ragdoll",
		],
		label: "Looks and effects",
	},
	{
		categories: ["Consumable", "Weapon", "Passive"],
		label: "Use in game",
	},
	{
		categories: [
			"Chest",
			"Trading Card",
			"Battle Pass",
			"Pet Egg",
			"Pet Food",
			"Badge",
			"Event Coin",
			"Miscellaneous",
			"Trash",
		],
		label: "Chests, cards and more",
	},
	{
		categories: ["Site Look", "Profile Theme", "Site Theme"],
		label: "Looks for the website",
	},
];

/** The types that come out with the pets. */
const RELEASED_WITH_PETS: readonly string[] = [
	...PET_ITEM_TYPES,
	PET_TITLE_ITEM_TYPE,
];

/** Whether players see this item type: the pet types wait for their release. */
export const isShownItemType = (type: string): boolean =>
	PETS_PUBLIC || !RELEASED_WITH_PETS.includes(type);

/** The categories players can pick, on the site and in the game's menus. */
export const SHOWN_SHOP_CATEGORIES: readonly ShopCategory[] =
	SHOP_CATEGORIES.filter(isShownItemType);

/** The same without "Any". */
export const SHOWN_SHOP_ITEM_CATEGORIES: readonly ShopCategory[] =
	SHOP_ITEM_CATEGORIES.filter(isShownItemType);

/** The groups players see: without a hidden category, and none is empty. */
export const SHOWN_SHOP_CATEGORY_GROUPS: readonly ShopCategoryGroup[] =
	SHOP_CATEGORY_GROUPS.map(({ categories, label }) => ({
		categories: categories.filter(isShownItemType),
		label,
	})).filter(({ categories }) => categories.length > 0);
