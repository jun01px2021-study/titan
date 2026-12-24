// The shop's categories (load_categories.php), "Any" first: the one list the
// website shop, the shop API and the in-game shop (`GET /api/game/v1/catalog`
// sends it to titan-store's Browse Shop, #1322) all read. Each entry is a
// stored item type; an item is in a category when its type is that entry,
// and players read the entry through `itemTypeName` (./item-type-names).
// Tools and Paint Cans are not here: they are in Consumable, as the
// sub-categories of ./consumable-kinds (#1829), and a new tool goes there.
// A new category is one new entry here: the site's chips, the API filter, the
// in-game shop and the in-game backpack (`GET /api/game/v1/item-categories`,
// #234) pick it up on their own. Its backpack commands, if any, are in
// ./item-type-menu.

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
	// How a dead body looks in game (./death-ragdolls, #1485).
	"Death Ragdoll",
	// Shown over the owner's head while they are AFK (./afk-sprites, #1435).
	"AFK Sprite",
	// Worn on the back in game (./backblings, #332).
	"Backbling",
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
