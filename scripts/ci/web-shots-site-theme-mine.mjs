// Test data of the site themes a player owns (titantf/titan#1784) for the Web
// shots workflow, the set "site-themes-mine" of web-shots-fixtures.mjs: a
// made-up player owns the five live themes and wears Mann Co. Catalog.
// "refetch" first, then on
// - any page: the account menu > Theme lists them beside the free themes,
// - /inventory/me?category=Site+Theme: the five copies, each with its actions,
// - /loadout/website: the "Website" slot and its picker.
// Nothing of it reaches titan.tf.

/** The last id the API takes; no titan.tf player has it. */
const STEAM_ID = "76561199999999999";

/** The live catalog items, named by their live ids. */
const THEMES = [
	["mann-co", "Mann Co. Catalog", "Rare", 24_000, "6b2cfb327e337be1949ce16b"],
	[
		"drawing-board",
		"Drawing Board",
		"Rare",
		24_000,
		"6b2cfb337e337be1949ce16c",
	],
	[
		"scream-fortress",
		"Scream Fortress",
		"Epic",
		48_000,
		"6b2d10499596b6de009fed6a",
	],
	["australium", "Australium", "Legendary", 90_000, "6b2d10499596b6de009fed6b"],
	["saturnrise", "Saturnrise", "Mythic", 150_000, "6b2d10499596b6de009fed6c"],
];

const OWNED = THEMES.map(([id, name, quality, price, itemId], index) => ({
	count: 1,
	description: "Site theme.",
	favourite: false,
	function: "",
	id: `theme-copy-${index}`,
	image: `/site-look/site-${id}`,
	itemId,
	level: null,
	levelRange: null,
	limited: false,
	name,
	price,
	quality,
	sale: 0,
	serial: 900_021 + index,
	type: "Site Theme",
}));

const EQUIP = /^\/api\/flair\/equip$/;

/** The set for one signed-in test player; `inventory` answers their backpack. */
export const siteThemesMine = (viewer, inventory) => () => {
	let equipped = { siteTheme: "site-mann-co" };
	return {
		reads: {
			...inventory(OWNED).reads,
			"/api/core/viewer": () => ({
				...viewer,
				flair: equipped,
				profile: {
					activityStreak: 0,
					avatar: "",
					createdAt: null,
					daily: {},
					id: "test-profile",
					legacyId: null,
					name: viewer.user.name,
					nameColor: "",
					plusUntil: null,
					score: 0,
					steamId: STEAM_ID,
					username: null,
				},
				user: { ...viewer.user, steamId: STEAM_ID },
			}),
			"/api/flair/mine": () => ({
				badgeYear: null,
				credits: viewer.balances.credits,
				equipped,
				items: [],
				owned: THEMES.map(([id]) => `site-${id}`),
				progress: {},
			}),
		},
		writes: [
			{
				answer: (_match, { itemId, kind }) => {
					equipped = { ...equipped, [kind]: itemId ?? undefined };
					return { equipped };
				},
				method: "PUT",
				path: EQUIP,
			},
		],
	};
};
