// Test data of "one item view everywhere" (#1621) for the Web shots workflow,
// the set "one-copy" of web-shots-fixtures.mjs: a made-up player with one
// Unusual, painted title and one worn giant weapon, the same two copies in
// every place. No copy has both paint and wear: only titles and name tags take
// paint, only kept weapons wear. "refetch" first, then on
// - /feed/recent: '.ann-item [data-item-hover]' is the banner of a post,
//   'a.item-card [data-item-hover]' the card in a text,
// - /inventory/me, "hover:" on a copy: how far it is in its level (#300),
// - /inventory/me: both copies, two chests that give them, a present, and a
//   second title that is on hold for 3 days (#483),
// - /market/mine: '#my-listings [data-item-hover]',
// - any page: the bell ('click:[data-rail-bell]', on a phone
//   'click:button[aria-label^="Notifications"]'),
// - /collection/me: press the title, "Select item to slot" lists its copies,
// - /loadout: the title is worn; press it for the same three copies. The
//   minigun is the Heavy's primary (?class=heavy), an Acrylic Sword the
//   Demoman's melee (?class=demoman, #1650),
// - /market/6b2bf1f1a21284bcabe8491d: "Trade for it" takes one of the same
//   three titles, '[role="dialog"] li [data-item-hover]'.
// A trade: on /inventory/me open the present, "Send in a trade", type
// TRADE_URL, "Continue"; the title is on the table then.

import { postOf } from "./web-shots-post-edit.mjs";

/** The link of a player who does not exist, for the trade's address field. */
export const TRADE_URL =
	"https://titan.tf/trading/new?partner=test&secret=test";

const AT = "2026-12-20T12:00:00.000Z";
const PRICE = 500;
const PRESENT_ID = "one-copy-present";
const SOMEONE = { avatar: "", name: "TEST DATA", nameColor: "", steamId: null };
const PARTNER = {
	avatar: "",
	legacyId: null,
	name: "TEST DATA",
	nameColor: "",
	steamId: "0",
	userId: "test-partner",
};

/** The live catalog items, named by their live ids. */
const TITLE = {
	gift: { at: AT, giver: SOMEONE, kind: "gift", via: null },
	image: "images/items/name_tag.png",
	itemId: "6b2a909fc32bb8d98d96327d",
	level: 87,
	name: "Title: Main Character",
	paint: { at: AT, key: "titan-teal", spec: "4FE3D0" },
	quality: "Legendary",
	serial: 900_001,
	type: "Player Title",
	unusual: { id: 13, name: "Burning Flames" },
};
const GUN = {
	image: "/assets/tf/icons/backpack/weapons/w_models/w_minigun.webp",
	itemId: "6b2bf1f1a21284bcabe8491d",
	level: 42,
	name: "Giant Heavy's Minigun",
	quality: "Mythic",
	serial: 900_002,
	type: "Custom Weapon",
	wear: { left: 200, max: 400, name: "Field-Tested", percent: 50 },
};
const COPIES = [TITLE, GUN];

/** The copy as the feed, the market and a trade name it: `id` is the item's. */
const byId = ({ itemId, ...copy }) => ({ ...copy, id: itemId });
const marketItem = (copy) => ({
	...byId(copy),
	description: "",
	legacyId: null,
	price: 0,
});

/** The copy as an inventory row. */
const row = (id, copy) => ({
	count: 1,
	description: "",
	favourite: false,
	function: copy === TITLE ? "FFD700" : "",
	id,
	legacyId: null,
	levelRange: null,
	limited: false,
	price: 0,
	sale: 0,
	...copy,
});
/** The title once more, just bought with real money (#483). */
const HELD = {
	...TITLE,
	gift: null,
	level: 12,
	paint: null,
	serial: 900_006,
	unusual: null,
};
const OWNED = [
	row("one-copy-title", TITLE),
	row("one-copy-gun", GUN),
	row("one-copy-held", HELD),
	row(PRESENT_ID, {
		image: "art/items/wrapped-gift.webp",
		itemId: "test-item-present",
		level: null,
		name: "A Carefully Wrapped Gift",
		quality: "Uncommon",
		serial: null,
		type: "Present",
		wrap: { at: AT, by: SOMEONE, self: true },
	}),
];

/** The details block of a copy, as /api/items/history/<serial>/details. */
const details = ({ level, wear = null }, facts) => ({
	collection: null,
	level,
	paint: null,
	season: null,
	titleSize: null,
	unusual: null,
	uses: ["trade", "gift", "market", "shop", "craft", "delete"].map((kind) => ({
		allowed: kind !== "craft",
		kind,
		note: null,
	})),
	weapon: null,
	wear,
	...facts,
});

/** The held copy's window reads its details with the copy. */
const HELD_WINDOW = "/api/inventory/items/one-copy-held";
/** What a hold stops, and how the server words it (market/item-hold.ts). */
const HOLD_BLOCKS = ["gift", "market", "trade"];
const heldDetails = () => {
	const until = new Date(Date.now() + 2 * 86_400_000);
	const end = until.toLocaleString("en-GB", {
		day: "numeric",
		hour: "2-digit",
		minute: "2-digit",
		month: "short",
		timeZone: "UTC",
		year: "numeric",
	});
	const text = `On hold until ${end} UTC: an item bought with real money or new gems cannot be sold, traded or given for 3 days.`;
	const free = details(HELD, {});
	return {
		...free,
		hold: { reason: "bought", text, until: until.toISOString() },
		uses: free.uses.map((use) =>
			HOLD_BLOCKS.includes(use.kind)
				? { ...use, allowed: false, note: text }
				: use
		),
	};
};

const HTML_SIGNS = { '"': "&quot;", "&": "&amp;", "'": "&#39;", "<": "&lt;" };
const escapeHtml = (text) =>
	text.replace(/["&'<]/g, (sign) => HTML_SIGNS[sign]);

/** A copy's card in a text, as the server writes it. */
function textCard({ image, itemId, name, quality, serial, type, ...marks }) {
	const data = {
		copy: JSON.stringify({ ...marks, serial }),
		fn: "",
		image: image.startsWith("/") ? image : `/assets/${image}`,
		item: itemId,
		quality,
		type,
	};
	const attributes = Object.entries(data)
		.map(([key, value]) => `data-${key}="${escapeHtml(value)}"`)
		.join(" ");
	return `<a href="/item/${serial}" class="item-card" ${attributes}>${escapeHtml(name)}</a>`;
}

/** Two posts: what was found, and a text with both cards. */
const posts = (viewer) => [
	{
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
			title: "TEST DATA unboxed 2 rare items",
		},
		html: "",
		id: "000000000000000000001621",
		kind: "rare_drop",
	},
	{
		...postOf(viewer, "TEST DATA", null),
		html: `<p>TEST DATA: ${COPIES.map(textCard).join(" ")}</p>`,
		id: "000000000000000000001622",
	},
];

const listing = (copy, index) => ({
	createdAt: AT,
	forItems: false,
	id: `00000000000000000000162${index}`,
	item: marketItem(copy),
	legacyId: null,
	price: PRICE,
	seller: PARTNER,
	serial: copy.serial,
	viewerCanFulfil: false,
	wants: [],
});

/** What the server writes when each copy is sold (market/listings.ts). */
const SOLD = [
	"Unusual Legendary Title: Main Character (Level 87 Title, Unusual Effect: Burning Flames, Paint Color: Titan Teal)",
	"Mythic Giant Heavy's Minigun (Level 42 Custom Weapon, Field-Tested, 200 of 400)",
];
const notes = () =>
	SOLD.map((sold, index) => ({
		actor: null,
		category: "market",
		createdAt: new Date(Date.now() - (index + 1) * 60_000).toISOString(),
		href: "/market/mine",
		id: `one-copy-note-${index}`,
		message: `Your ${sold} on the Marketplace has been sold to TEST DATA for $5.00.`,
		read: false,
		title: "Item Sold",
		type: "market.listing.sold",
		viewed: true,
	}));

/** The entry of a copy in a trade: the title has the present's id, so it is picked. */
const entries = () =>
	COPIES.map((copy, index) => ({
		favourite: false,
		inventoryItemId: index === 0 ? PRESENT_ID : "one-copy-gun",
		item: marketItem(copy),
	}));

/** The title three times: as it is, plain with a level, and without a level. */
const PLAIN = { paint: null, unusual: null };
const SLOT_COPIES = [
	row("one-copy-title", TITLE),
	row("one-copy-plain", { ...TITLE, ...PLAIN, level: 12, serial: 900_003 }),
	row("one-copy-old", { ...TITLE, ...PLAIN, level: null, serial: 900_004 }),
];

/** The minigun listed for a title, and the copies the test player can give. */
const WANTED = {
	description: "",
	id: TITLE.itemId,
	image: TITLE.image,
	legacyId: null,
	name: TITLE.name,
	price: 0,
	quality: TITLE.quality,
	type: TITLE.type,
};
const forTitle = () => ({
	...listing(GUN, 9),
	forItems: true,
	price: 0,
	viewerCanFulfil: true,
	wants: [{ have: SLOT_COPIES.length, item: WANTED, quantity: 1 }],
});
const tradeOptions = () => ({
	canFulfil: true,
	credits: 0,
	wants: [
		{
			copies: SLOT_COPIES.map(({ id, ...copy }) => ({
				...copy,
				equipped: false,
				inventoryItemId: id,
			})),
			item: WANTED,
			picked: ["one-copy-plain"],
			quantity: 1,
		},
	],
});

/** The Loadout: the title and the gun are worn in every preset. */
const PRESETS = Array.from({ length: 8 }, (_, preset) => preset);
const TITLE_SLOT = {
	category: TITLE.type,
	favourite: false,
	group: "Name",
	item: SLOT_COPIES[0],
	label: "Title",
	poolSize: null,
	random: false,
	rolled: null,
	slot: 77,
};
const loadout = () => ({
	activePreset: 0,
	presets: PRESETS.map((preset) => ({ preset, slots: [TITLE_SLOT] })),
});
const SWORD = {
	attrs: [{ id: 134, value: 1 }],
	classType: 4,
	defindex: 132,
	icon: "/assets/tf/icons/backpack/weapons/c_models/c_claymore/c_claymore.webp",
	inventoryId: "one-copy-sword",
	itemId: "test-item-sword",
	level: null,
	name: "Acrylic Sword (Lvl 5)",
	quality: "Mythic",
	serial: 900_005,
	slot: 2,
	source: "titan",
	type: "Custom Weapon",
	wear: null,
};
const weapons = () => ({
	copies: [
		{
			...GUN,
			attrs: [],
			classType: 6,
			defindex: 15,
			icon: GUN.image,
			inventoryId: "one-copy-gun",
			slot: 0,
			source: "giant",
			tier: "mythic",
		},
		{ ...SWORD, image: SWORD.icon },
	],
	presets: PRESETS.map((preset) => ({
		picks: [
			{ classType: 6, inventoryId: "one-copy-gun", slot: 0 },
			{ classType: 4, inventoryId: SWORD.inventoryId, slot: 2 },
		],
		preset,
	})),
});

/** The collection book with that title in it, not slotted yet. */
const book = (_live, query) => ({
	count: 0,
	owner: {
		avatar: "",
		isOwner: true,
		maxSlots: 1000,
		name: "TEST DATA",
		privateInventory: false,
		steamId: "0",
	},
	percent: 0,
	sections: [
		{
			count: 0,
			items: [
				{
					available: true,
					image: TITLE.image,
					itemId: TITLE.itemId,
					name: TITLE.name,
					owned: false,
					quality: TITLE.quality,
				},
			],
			key: "test-titles",
			title: "Titles",
			total: 1,
		},
	],
	total: 1,
	view: query.get("view") ?? "book",
});

/** The set for one signed-in test player; the page's own sets fill the rest. */
export const oneCopy = (viewer, inventory, chestOpen) => () => {
	const chests = chestOpen(
		COPIES.map((copy) => ({ ...row("", copy), id: undefined }))
	);
	const own = inventory(OWNED).reads;
	return {
		reads: {
			...own,
			...chests.reads,
			[HELD_WINDOW]: () => ({ ...own[HELD_WINDOW](), details: heldDetails() }),
			"/api/core/notifications": () => ({ items: notes(), nextCursor: null }),
			"/api/core/viewer": () => ({
				...viewer,
				unreadNotifications: SOLD.length,
			}),
			[`/api/inventory/collection/available/${TITLE.itemId}`]: () => ({
				items: SLOT_COPIES,
			}),
			"/api/inventory/collection/me": book,
			"/api/inventory/loadout": loadout,
			"/api/inventory/loadout/options": () => ({ items: SLOT_COPIES }),
			"/api/inventory/loadout/weapons": weapons,
			"/api/items/history/900001/details": () => ({
				details: details(TITLE, {
					levelXp: 9200,
					paint: "Titan Teal",
					unusual: TITLE.unusual.name,
				}),
			}),
			"/api/items/history/900006/details": () => ({ details: heldDetails() }),
			"/api/items/history/900002/details": () => ({
				details: details(GUN, {
					levelXp: 2650,
					weapon: {
						fits: "Heavy primary",
						held: [],
						source: "giant",
						stats: [{ text: "+50% damage bonus", tone: "good" }],
						tier: "mythic",
					},
				}),
			}),
			"/api/market/inventory": () => ({ items: entries() }),
			[`/api/market/items/${GUN.itemId}/listings`]: () => ({
				items: [forTitle()],
				nextCursor: null,
			}),
			[`/api/market/items/${GUN.itemId}/me`]: () => ({
				myOrder: null,
				owned: 0,
				sellInventoryItemId: null,
				sellNow: null,
			}),
			[`/api/market/listings/${forTitle().id}/trade`]: tradeOptions,
			"/api/market/listings/mine": () => ({ items: COPIES.map(listing) }),
			"/api/market/trades/partner": () => ({ partner: PARTNER, status: "ok" }),
			"/api/market/trades/partner/inventory": () => ({
				canRequestCredits: false,
				canRequestGems: false,
				items: entries(),
				partner: PARTNER,
			}),
			// One page: with the live cursor the list kept on loading empty ones.
			"/api/social/feed": (live) => ({
				...live,
				items: posts(viewer),
				nextCursor: null,
				pinned: [],
				threads: [],
			}),
		},
		writes: chests.writes,
	};
};
