// Test data of an Unusual Gravestone Message (#1722) for the Web shots
// workflow, the set "unusual-gravestone" of web-shots-fixtures.mjs: a made-up
// player owns one. "refetch" first, on /inventory/me, then open it. The answers
// have the shape of the live API.

const GRAVESTONE = {
	count: 1,
	description: "",
	favourite: false,
	function: "#FFD700|Not dead, just respawning with style",
	id: "unusual-gravestone",
	image: "/assets/images/items/name_tag.png",
	itemId: "test-item-gravestone",
	legacyId: null,
	level: 42,
	levelRange: null,
	limited: false,
	name: "Gravestone Message: Respawning With Style",
	price: 0,
	quality: "Legendary",
	sale: 0,
	serial: null,
	type: "Gravestone Message",
	unusual: { id: 13, name: "Burning Flames" },
};

/** The set for one signed-in test player; `inventory` answers their backpack. */
export const unusualGravestone = (viewer, inventory) => () => ({
	reads: {
		...inventory([GRAVESTONE]).reads,
		"/api/core/viewer": () => viewer,
	},
	writes: [],
});
