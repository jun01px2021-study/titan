// Test data that puts one live item, the Dud Nuke, in places a signed-out
// visitor cannot see it, so its card can be shot from each of them (#1621).
// The set "contract-item" of web-shots-fixtures.mjs: "refetch" first, then
// the first item reward on /contracts/bounties is the Dud Nuke. The sets
// "inventory", "chest-open" and "santa-nuke" hold it too.

/** The live catalog item, named by its live id. */
export const DUD_NUKE = {
	image: "art/items/dud-nuke.webp",
	itemId: "6b26a0a0241e21f7de36799d",
	name: "Dud Nuke",
	quality: "Epic",
};

/** A made-up item a chest gives, with real art. */
export const chestItem = (name, quality, art) => ({
	description: "",
	function: "",
	image: `art/items/${art}.webp`,
	itemId: `test-item-${art}`,
	legacyId: null,
	levelRange: { max: 100, min: 1 },
	limited: false,
	name,
	price: 0,
	quality,
	sale: 0,
	type: "Consumable",
});

/** The live contracts with one item reward changed to the Dud Nuke. */
export const contractItem = () => ({
	reads: {
		"/api/progression/hub": (live) => {
			let done = false;
			const swap = (reward) => {
				if (done || reward.kind !== "item") {
					return reward;
				}
				done = true;
				const { itemId: id, ...item } = DUD_NUKE;
				return { ...reward, amount: 1, item: { ...item, id } };
			};
			return {
				...live,
				contracts: live.contracts.map((contract) => ({
					...contract,
					rewards: contract.rewards.map(swap),
				})),
			};
		},
	},
	writes: [],
});
