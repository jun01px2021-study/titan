// The shop's categories (load_categories.php), "Any" first: the one list the
// website shop, the shop API and the in-game shop (`GET /api/game/v1/catalog`
// sends it to titan-store's Browse Shop, #1322) all read. Each entry is a
// stored item type; an item is in a category when its type is that entry,
// and players read the entry through `itemTypeName` (./item-type-names).
// A new category is one new entry here: the site's chips, the API filter and
// the game menu pick it up on their own.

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
	// Worn next to the owner's name (./player-titles, #932).
	"Player Title",
	// Shown above the owner's Engineer buildings (./building-titles, #1346).
	"Building Title",
	// How a dead body looks in game (./death-ragdolls, #1485).
	"Death Ragdoll",
	// Shown over the owner's head while they are AFK (./afk-sprites, #1435).
	"AFK Sprite",
	// Used on a name tag or title to recolour it (./item-paint, #1357).
	"Paint Can",
	// Used on a title to change its size above the head (./title-size, #1676).
	"Title Resizer",
	// Used on an item to write your own name or line on it (./item-tags, #1358).
	"Naming Tag",
	"Description Tag",
	// Used on an item to count kills on it, and to move them (./strange-tools).
	"Strangifier",
	"Strange Count Transfer Tool",
	// Looks worn on the website: Flair and Wardrobe items (./site-items, #933).
	"Site Look",
	// A whole profile look in one item (./flair-themes, #1616).
	"Profile Theme",
] as const;

export type ShopCategory = (typeof SHOP_CATEGORIES)[number];

/** The categories that hold items: every entry but "Any". */
export const SHOP_ITEM_CATEGORIES: readonly ShopCategory[] =
	SHOP_CATEGORIES.slice(1);
