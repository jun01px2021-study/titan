// Test data of the Gift Stuffed Stocking (#1766) for the Web shots workflow, the
// set "stocking" of web-shots-fixtures.mjs: a made-up player with four of them.
// "refetch" first, then on
// - /inventory/me: open one, its window has the Open button,
// - /inventory/me?category=Chest: open one or all. "What's inside" is the live
//   API's own answer, and what comes out here are items of that live list.

const STOCKING = {
	description:
		"Contains an assortment of goodies for\ngood little Mercenaries.\n\nThis is a limited use item. Uses: 1",
	function: "Chest_WinterStocking",
	image: "/assets/images/items/miscellaneous/gift_stuffed_stocking.png",
	itemId: "6b17c15fc0fdef37b62cf58d",
	legacyId: 2299,
	levelRange: { max: 100, min: 1 },
	limited: false,
	name: "Gift Stuffed Stocking",
	price: 0,
	quality: "Common",
	sale: 0,
	type: "Miscellaneous",
};

/** Live items of the two Nice pools, named by their live ids. */
const PULLS = [
	["6b17c161c0fdef37b62cff9b", "Tee Hee", "Epic", "Emote", "emotes/3479"],
	[
		"6b17c15fc0fdef37b62cf67a",
		"Naughty Nice",
		"Common",
		"Name Dye",
		"name_paint",
	],
	[
		"6b17c161c0fdef37b62cffb3",
		"Titanic Flute",
		"Epic",
		"Death Cry",
		"death_sound",
	],
	["6b17c15fc0fdef37b62cf679", "Polar Red", "Common", "Name Dye", "name_paint"],
].map(([itemId, name, quality, type, picture]) => ({
	description: "",
	function: "",
	image: `/assets/images/items/${picture}.png`,
	itemId,
	legacyId: null,
	levelRange: { max: 100, min: 1 },
	limited: false,
	name,
	price: 0,
	quality,
	sale: 0,
	type,
}));

/** The id of the first chest of `chestOpen`, so the window opens that one. */
const FIRST = "test-chest-0";
const WINDOW = `/api/inventory/items/${FIRST}`;

/** The set for one signed-in test player with a backpack and chests to open. */
export const stocking = (viewer, inventory, chestOpen) => () => {
	const owned = inventory([
		{
			...STOCKING,
			count: 1,
			favourite: false,
			id: FIRST,
			level: 42,
			serial: 1,
		},
	]);
	const chests = chestOpen(PULLS, STOCKING);
	const reads = {
		...owned.reads,
		...chests.reads,
		"/api/core/viewer": () => viewer,
		[WINDOW]: () => {
			const answer = owned.reads[WINDOW]();
			return { ...answer, actions: { ...answer.actions, primary: "open" } };
		},
	};
	// The live API answers what is inside, with the live odds.
	const inside = `/api/inventory/chests/contents/${STOCKING.itemId}`;
	return {
		reads: Object.fromEntries(
			Object.entries(reads).filter(([path]) => path !== inside)
		),
		writes: chests.writes,
	};
};
