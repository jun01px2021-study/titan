// Test data of "one place for everything worn on the site" (#1781) for the Web
// shots workflow, the set "theme" of web-shots-fixtures.mjs: a made-up player
// owns the live profile theme Saturnrise and the live Party hat and wears
// neither. "refetch" first, then on
// - /inventory/me?category=Site+Look.theme: the theme and the look panel; its
//   "Profile theme (empty)" slot opens the picker the Loadout has too, and a
//   locked tile there is an item the player does not own,
// - /market?type=Site+Look.theme: one theme is listed.
// The Shop and the item catalog have the live theme without test data.
//
// The set "theme-mixed" is the same player with pieces of several sets on
// (#1850): /loadout/website shows the card.

/** The last id the API takes; no titan.tf player has it. */
const STEAM_ID = "76561199999999999";
const PRICE = 250_000;

/** The live catalog items, named by their live ids. */
const THEME = {
	description:
		"Profile theme. The view from Titan, the moon this place is named after. A rocket jumper hangs in the haze while Saturn comes up.",
	image: "/site-look/theme-titan",
	itemId: "6b2bb56819643d5998da8359",
	legacyId: 4363,
	name: "Saturnrise",
	price: 90_000,
	quality: "Legendary",
	type: "Profile Theme",
};
const HAT = {
	description: "",
	image: "/site-look/hat-party",
	itemId: "6b2a43196fae653228550d4c",
	legacyId: 4300,
	name: "Party hat",
	price: 3000,
	quality: "Common",
	type: "Site Look",
};

const copy = (item, id, serial) => ({
	count: 1,
	favourite: false,
	function: "",
	id,
	level: null,
	levelRange: null,
	limited: false,
	sale: 0,
	serial,
	...item,
});
const OWNED = [
	copy(THEME, "theme-copy", 900_011),
	copy(HAT, "hat-copy", 900_012),
];

/** The filter value of each copy's kind (packages/contracts item-type-filter). */
const KINDS = new Map([
	["theme-copy", "Site Look.theme"],
	["hat-copy", "Site Look.hat"],
]);
const ITEMS = "/api/inventory/users/me/items";

/** The backpack, whose list also knows the filters of the site look. */
function backpack(inventory) {
	const { reads } = inventory(OWNED);
	return {
		...reads,
		[ITEMS]: (live, query) => {
			const page = reads[ITEMS](
				live,
				new URLSearchParams({ search: query.get("search") ?? "" })
			);
			const asked = query.get("category") ?? "Any";
			const items = page.items.filter(
				({ id }) =>
					asked === "Any" || asked === "Site Look" || asked === KINDS.get(id)
			);
			return {
				...page,
				facets: {
					...page.facets,
					types: [
						{ count: OWNED.length, value: "Site Look" },
						...[...KINDS.values()].map((value) => ({ count: 1, value })),
					],
				},
				items,
				total: items.length,
			};
		},
	};
}

/** The theme as a row of the Marketplace. */
const listed = () => {
	const { itemId: id, ...item } = THEME;
	return {
		count: 1,
		forItemsCount: 0,
		item: { ...item, effect: null, id },
		listedAt: "2026-12-20T12:00:00.000Z",
		median24h: null,
		minPrice: PRICE,
		spark: [],
		topOrder: null,
		volume24h: 0,
	};
};

const EQUIP = /^\/api\/flair\/equip$/;

/** A look of pieces from four sets (packages/contracts flair-themes). */
export const MIXED_LOOK = {
	backdrop: "backdrop-theme-midnight",
	banner: "banner-theme-coldfront",
	frame: "frame-theme-vault",
	nameStyle: "name-theme-vault",
	nameplate: "plate-theme-titan",
};

/**
 * The set for one signed-in test player; `inventory` answers their backpack
 * and `worn` is the look they start with, all of it theirs.
 */
export const theme =
	(viewer, inventory, worn = {}) =>
	() => {
		let equipped = worn;
		return {
			reads: {
				...backpack(inventory),
				"/api/core/viewer": () => ({
					...viewer,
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
					owned: ["theme-titan", "hat-party", ...Object.values(worn)],
					progress: {},
				}),
				"/api/market/browse": (live) => ({
					...live,
					items: [listed(), ...live.items],
					total: live.total + 1,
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
