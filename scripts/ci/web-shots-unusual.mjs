// Test data of the Unusual item types (#1727) for the Web shots workflow, the
// set "unusual-types" of web-shots-fixtures.mjs: a made-up player with one
// Unusual copy of each type a chest can give as Unusual, and one Rare and one
// Uncommon chest. "refetch" first, then on
// - /inventory/me: open a copy, its preview plays the effect,
// - /inventory/me?category=Chest: "What's inside" shows a chest's odds. Only the
//   chest in the backpack is made up: what it gives comes from the live API.

const COPY = {
	count: 1,
	description: "",
	favourite: false,
	legacyId: null,
	levelRange: null,
	limited: false,
	price: 0,
	sale: 0,
};
const BURNING_FLAMES = { id: 13, name: "Burning Flames" };
const SUNBEAMS = { id: 17, name: "Sunbeams" };
const NAME_TAG = "images/items/name_tag.png";

/** The live catalog items, named by their live ids. */
const ITEMS = [
	{
		function: "Toolbox",
		image: "art/items/afk-toolbox.webp",
		itemId: "6b2c006973a1abc413116d6f",
		name: "AFK Sprite: Toolbox Nap",
		quality: "Rare",
		type: "AFK Sprite",
		unusual: BURNING_FLAMES,
	},
	{
		function: "1857",
		image: "images/items/emotes/1857.png",
		itemId: "6b17c15ec0fdef37b62ce50e",
		name: "FeelsBadMan",
		quality: "Rare",
		type: "Emote",
		unusual: SUNBEAMS,
	},
	{
		function: "floss",
		image: "art/items/floss.webp",
		itemId: "6b2c006873a1abc413116d69",
		name: "Taunt: Floss",
		quality: "Epic",
		type: "Taunt",
		unusual: { id: 3253, name: "Mystic Snow Festival" },
	},
	{
		function: "FFD700",
		image: NAME_TAG,
		itemId: "6b2a9077c32bb8d98d9631b1",
		name: "Building Title: Eighth Wonder",
		quality: "Legendary",
		type: "Building Title",
		unusual: BURNING_FLAMES,
	},
	{
		function: "#40E0D0|Frequent visitor, please keep my place",
		image: NAME_TAG,
		itemId: "6b2a43196fae653228550d26",
		name: "Gravestone Message: Frequent Visitor",
		quality: "Epic",
		type: "Gravestone Message",
		unusual: SUNBEAMS,
	},
	{
		function: "FFD700",
		image: NAME_TAG,
		itemId: "6b2a909fc32bb8d98d96327d",
		name: "Title: Main Character",
		quality: "Legendary",
		type: "Player Title",
		unusual: BURNING_FLAMES,
	},
];
const OWNED = ITEMS.map((item, index) => ({
	...COPY,
	id: `unusual-${index}`,
	level: 87 - index * 9,
	serial: 900_010 + index,
	...item,
}));

const CHESTS = [
	["6b17c15fc0fdef37b62cf6b4", "Rare"],
	["6b17c15fc0fdef37b62cf6b3", "Uncommon"],
].map(([itemId, quality]) => ({
	...COPY,
	function: "Chest",
	image: "/assets/images/items/miscellaneous/chest.png",
	itemId,
	name: "Chest",
	quality,
	type: "Miscellaneous",
}));

/** The set for one signed-in test player; `inventory` answers their backpack. */
export const unusualTypes = (viewer, inventory) => () => ({
	reads: {
		...inventory(OWNED).reads,
		"/api/core/viewer": () => viewer,
		"/api/inventory/chests": () => ({
			items: CHESTS.map((chest, index) => ({
				...chest,
				id: `unusual-chest-${index}`,
			})),
			kinds: CHESTS,
			limit: 120,
			page: 1,
			pages: 1,
			total: CHESTS.length,
		}),
	},
	writes: [],
});
