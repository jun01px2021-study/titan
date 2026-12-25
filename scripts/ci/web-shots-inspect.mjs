// Test data of the item viewer (#2037) for the Web shots workflow, the set
// "inspect" of web-shots-fixtures.mjs: a made-up player with one item of every
// kind that Inspect opens, each on a copy with a look of its own (an effect, a
// paint, a name). "refetch" first, on /inventory/me: "hover:" on a tile (on a
// phone "hold:"), then Inspect in its card. TF2 items need no test data:
// /loadout/builder opens them signed out.
const AT = "2026-12-20T12:00:00.000Z";
const BURNING_FLAMES = { id: 13, name: "Burning Flames" };
const SUNBEAMS = { id: 17, name: "Sunbeams" };
const NAME_TAG = "images/items/name_tag.png";
const GUN_SERIAL = 900_301;

const painted = (spec) => ({ at: AT, key: "custom", spec });

const GUN = {
	customName: "Test Minigun",
	image: "/assets/tf/icons/backpack/weapons/w_models/w_minigun.webp",
	name: "Giant Heavy's Minigun",
	quality: "Mythic",
	serial: GUN_SERIAL,
	type: "Custom Weapon",
	wear: { left: 200, max: 400, name: "Field-Tested", percent: 50 },
};

/** One of each kind (components/items/inspect/inspect-kind.ts). */
const ITEMS = [
	GUN,
	{
		function: "floss",
		image: "art/items/floss.webp",
		name: "Taunt: Floss",
		type: "Taunt",
		unusual: SUNBEAMS,
	},
	{
		function: "max_head",
		image: "art/mini-hats/max_head.webp",
		name: "Mini Hat: Max's Severed Head",
		type: "Mini Hat",
		unusual: BURNING_FLAMES,
	},
	{
		image: "art/items/robot-head-pyro-giant.webp",
		name: "Boss Pyro Robot Head",
		type: "Robot Head",
	},
	{
		function: "bounty-head",
		head: {
			amountCents: 2_500_000,
			claimedAt: AT,
			class: "soldier",
			items: [
				{
					def: 378,
					effect: 13,
					model: null,
					paint: 0xb8_38_3b,
					quality: 5,
					style: null,
				},
			],
			server: null,
			team: "red",
			victim: { name: "TEST DATA", steamId: "0" },
		},
		image: "art/items/bounty-head.webp",
		name: "Bounty Head",
		type: "Bounty Head",
	},
	{
		function: "lantern",
		image: "art/items/backbling-lantern.webp",
		name: "Backbling: Lantern",
		paint: painted("66FF99"),
		type: "Backbling",
	},
	{
		image: "art/pets/items/balloonicorn.webp",
		name: "Balloonicorn",
		pet: {
			colour: "",
			effect: "",
			generation: 1,
			hunger: "fed",
			level: 10,
			mood: "brave",
			name: "Sir Sparkles",
			parents: [],
			perks: [{ key: "xp", tenths: 45 }],
			rarity: "Legendary",
			size: 100,
			skin: 0,
			species: 42,
			speciesName: "Balloonicorn",
			title: "",
			unusual: BURNING_FLAMES,
		},
		type: "Pet",
	},
	{
		function: "medal:contributor-5",
		image: "art/medals/contributor-5.webp",
		name: "Contributor V",
		type: "Medal",
	},
	{
		function: "materials/sprites/trails/icloud.vmt",
		image: "images/items/trails/icloud.png",
		name: "Trail: Cloud",
		paint: painted("FF6A88"),
		type: "Trail",
	},
	{
		function: "1857",
		image: "images/items/emotes/1857.png",
		name: "FeelsBadMan",
		type: "Emote",
	},
	{
		function: "Toolbox",
		image: "art/items/afk-toolbox.webp",
		name: "AFK Sprite: Toolbox Nap",
		type: "AFK Sprite",
	},
	{
		function: "FFD700",
		image: NAME_TAG,
		name: "Title: Main Character",
		type: "Player Title",
		unusual: BURNING_FLAMES,
	},
	{
		function: "e7b53b",
		image: NAME_TAG,
		name: "Name Tag: Arcade",
		type: "Name Tag",
	},
	{
		function: "FFD700",
		image: NAME_TAG,
		name: "Building Title: Eighth Wonder",
		type: "Building Title",
		unusual: SUNBEAMS,
	},
];

const OWNED = ITEMS.map((item, index) => ({
	count: 1,
	description: "",
	favourite: false,
	function: "",
	id: `inspect-${index}`,
	itemId: `test-item-inspect-${index}`,
	legacyId: null,
	level: 87 - index * 5,
	levelRange: null,
	limited: false,
	price: 0,
	quality: "Epic",
	sale: 0,
	serial: GUN_SERIAL + index,
	unusual: null,
	...item,
}));

/** What the 3D reads of the weapon: the Heavy's Minigun, from a giant. */
const gunDetails = () => ({
	details: {
		collection: null,
		level: OWNED[0].level,
		paint: null,
		season: null,
		titleSize: null,
		unusual: null,
		uses: [],
		weapon: {
			classType: 6,
			defindex: 15,
			fits: "Heavy primary",
			held: [],
			slot: 0,
			source: "giant",
			stats: [{ text: "+50% damage bonus", tone: "good" }],
			tier: "mythic",
		},
		wear: GUN.wear,
	},
});

/** The set for one signed-in test player; `inventory` answers their backpack. */
export const inspect = (viewer, inventory) => () => ({
	reads: {
		...inventory(OWNED).reads,
		"/api/core/viewer": () => viewer,
		[`/api/items/history/${GUN_SERIAL}/details`]: gunDetails,
	},
	writes: [],
});
