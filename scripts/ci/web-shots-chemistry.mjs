// Test data of the Chemistry page for the Web shots workflow, the set
// "chemistry" of web-shots-fixtures.mjs.

/** The item the test player looks for, to buy a set for it. */
const POT = {
	description: "",
	function: "Hat",
	image: "/assets/tf/icons/backpack/player/items/soldier/soldier_pot.webp",
	itemId: "6b26a0a0241e21f7de367001",
	legacyId: null,
	levelRange: null,
	limited: false,
	name: "Stainless Pot",
	parentId: null,
	price: 0,
	quality: "Genuine",
	sale: 0,
	type: "Hat",
	typeExplanation: null,
};

/** An empty bench and one item to buy a set for (/chemistry, "refetch" first). */
export const chemistry = (viewer) => () => ({
	reads: {
		"/api/chemistry": () => ({ active: [], completed: [], unopened: [] }),
		"/api/chemistry/targets": () => ({ items: [{ item: POT, owned: 12 }] }),
		"/api/core/viewer": () => viewer,
	},
	writes: [],
});
