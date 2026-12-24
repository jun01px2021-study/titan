// Test data of the purple border on Unusual copies (#1971) for the Web shots
// workflow, the set "unusual-pairs" of web-shots-fixtures.mjs: a made-up player
// with an Unusual and a plain copy of the same item side by side, in Rare, Epic
// (a purple rarity) and Legendary. "refetch" first, then on
// - /inventory/me: the pairs, and the Epic pair wrapped as own presents,
// - /market: 'section:has(#shelf-just-listed-title)',
// - /market/mine: '#my-listings',
// - /u/<a public profile>?tab=trades: for sale, and the latest trades,
// - /feed/recent: '.ann-item', a post with the pairs.
// The loadout and the item picker have such a pair in the set "one-copy".

import { postOf } from "./web-shots-post-edit.mjs";

const AT = "2026-12-20T12:00:00.000Z";
const NAME_TAG = "images/items/name_tag.png";
const SELLER = {
	avatar: "",
	legacyId: null,
	name: "TEST DATA",
	nameColor: "",
	steamId: "0",
	userId: "test-seller",
};

/** The live catalog items, named by their live ids. */
const PAIRS = [
	{
		function: "1857",
		image: "images/items/emotes/1857.png",
		itemId: "6b17c15ec0fdef37b62ce50e",
		name: "FeelsBadMan",
		quality: "Rare",
		type: "Emote",
		unusual: { id: 17, name: "Sunbeams" },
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
		itemId: "6b2a909fc32bb8d98d96327d",
		name: "Title: Main Character",
		quality: "Legendary",
		type: "Player Title",
		unusual: { id: 13, name: "Burning Flames" },
	},
].flatMap((item) => [item, { ...item, unusual: null }]);

const COPIES = PAIRS.map((item, index) => ({
	...item,
	level: 87 - index * 9,
	serial: 900_020 + index,
}));

/** The copy as an inventory row. */
const row = (copy, id, wrap = null) => ({
	count: 1,
	description: "",
	favourite: false,
	id,
	legacyId: null,
	levelRange: null,
	limited: false,
	price: 0,
	sale: 0,
	wrap,
	...copy,
});
const OWNED = [
	...COPIES.map((copy, index) => row(copy, `unusual-pair-${index}`)),
	...COPIES.filter(({ quality }) => quality === "Epic").map((copy, index) =>
		row(copy, `unusual-present-${index}`, { at: AT, by: null, self: true })
	),
];

/** The copy as the feed and the market name it: `id` is the item's. */
const byId = ({ itemId, ...copy }) => ({ ...copy, id: itemId });
const marketItem = (copy) => ({
	...byId(copy),
	description: "",
	legacyId: null,
	price: 0,
});
const LISTINGS = COPIES.map((copy, index) => ({
	createdAt: AT,
	forItems: false,
	id: `00000000000000000000197${index}`,
	item: marketItem(copy),
	legacyId: null,
	price: 500,
	seller: SELLER,
	serial: copy.serial,
	viewerCanFulfil: false,
	wants: [],
}));
const TRADES = COPIES.map((copy, index) => ({
	forItems: false,
	id: `unusual-trade-${index}`,
	item: marketItem(copy),
	price: 500,
	side: index % 2 ? "bought" : "sold",
	soldAt: AT,
	viaAuction: false,
	viaBuyOrder: false,
}));

const post = (viewer) => ({
	...postOf(viewer, "", null),
	event: {
		href: "/drops",
		icon: "box",
		items: {
			list: COPIES.map((copy) => ({
				...byId(copy),
				fn: "",
				href: `/item/${copy.serial}`,
			})),
			more: 0,
		},
		subtitle: "",
		title: `TEST DATA unboxed ${COPIES.length} rare items`,
	},
	html: "",
	id: "000000000000000000001971",
	kind: "rare_drop",
});

/** The set for one signed-in test player; `inventory` answers their backpack. */
export const unusualPairs = (viewer, inventory) => () => ({
	reads: {
		...inventory(OWNED).reads,
		"/api/core/viewer": () => viewer,
		"/api/market/listings/mine": () => ({ items: LISTINGS }),
		"/api/market/pulse": (live) => ({
			...live,
			justListed: LISTINGS.map(({ createdAt, forItems, id, item, price }) => ({
				createdAt,
				forItems,
				id,
				item,
				price,
			})),
		}),
		"/api/social/feed": (live) => ({
			...live,
			items: [post(viewer)],
			nextCursor: null,
			pinned: [],
			threads: [],
		}),
		// Every read of a profile comes here; only its trades are made up.
		"/api/social/profiles/*": (live) =>
			live?.listings && live.recent
				? { ...live, listings: LISTINGS, moreListings: false, recent: TRADES }
				: live,
	},
	writes: [],
});
