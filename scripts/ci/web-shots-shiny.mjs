// Test data of Shiny copies (#313), Iconic items (#299) and art pieces (#301)
// for the Web shots workflow, the set "shiny" of web-shots-fixtures.mjs: a
// made-up player has one title twice, plain and Shiny, a Shiny Unusual one, a
// finished artwork and some pieces. "refetch" first, then on
// - /inventory/me: every copy; press one for its window,
// - /market/mine: the two Shiny titles for sale,
// - /collection/art: one jigsaw half full, one full, one empty. "Finish the
//   artwork" asks first; nothing is ever sent.

const AT = "2026-12-20T12:00:00.000Z";

const copy = (id, item) => ({
	count: 1,
	description: "",
	favourite: false,
	function: "",
	id,
	itemId: `test-item-${id}`,
	legacyId: null,
	level: null,
	levelRange: null,
	limited: false,
	price: 0,
	sale: 0,
	serial: null,
	...item,
});

const TITLE = {
	function: "FFD700",
	image: "images/items/name_tag.png",
	itemId: "6b2a909fc32bb8d98d96327d",
	name: "Title: Main Character",
	quality: "Legendary",
	type: "Player Title",
};
const SHINY = [
	copy("shiny-title", { ...TITLE, level: 87, serial: 900_011, shiny: true }),
	copy("shiny-unusual", {
		...TITLE,
		level: 42,
		serial: 900_012,
		shiny: true,
		unusual: { id: 13, name: "Burning Flames" },
	}),
];
const OWNED = [
	...SHINY,
	copy("plain-title", { ...TITLE, level: 12, serial: 900_013 }),
	copy("artwork", {
		image: "art/items/art-halloween.webp",
		legacyId: 6200,
		name: "Artwork: Halloween",
		quality: "Iconic",
		type: "Artwork",
	}),
	copy("piece", {
		count: 3,
		image: "art/items/art-movie-night-5.webp",
		legacyId: 6215,
		name: "Art Piece: Movie Night 5/9",
		quality: "Rare",
		type: "Art Piece",
	}),
];

/** Nine pieces with these many copies each. */
const pieces = (counts) =>
	counts.map((copies, index) => ({ copies, free: copies, number: index + 1 }));
const ARTWORKS = [
	{ finished: 1, id: "halloween", pieces: pieces([1, 0, 2, 0, 1, 0, 0, 1, 0]) },
	{
		finished: 0,
		id: "movie-night",
		pieces: pieces([1, 1, 2, 1, 3, 1, 1, 1, 1]),
	},
	{
		finished: 0,
		id: "gravel-pit-night",
		pieces: pieces([0, 0, 0, 0, 0, 0, 0, 0, 0]),
	},
];

const listing = ({ id: _id, itemId, ...item }, index) => ({
	createdAt: AT,
	forItems: false,
	id: `00000000000000000000031${index}`,
	item: { ...item, id: itemId },
	legacyId: null,
	price: 500,
	seller: {
		avatar: "",
		legacyId: null,
		name: "TEST DATA",
		nameColor: "",
		steamId: "0",
		userId: "test-partner",
	},
	serial: item.serial,
	viewerCanFulfil: false,
	wants: [],
});

/** The set for one signed-in test player; `inventory` answers their backpack. */
export const shiny = (viewer, inventory) => () => ({
	reads: {
		...inventory(OWNED).reads,
		"/api/core/viewer": () => viewer,
		"/api/inventory/art": () => ({ artworks: ARTWORKS }),
		"/api/market/listings/mine": () => ({ items: SHINY.map(listing) }),
	},
	writes: [],
});
