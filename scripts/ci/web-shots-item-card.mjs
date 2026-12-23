// Test data that puts one live item, Name Tag: Arcade, in places a signed-out
// visitor cannot see it, so its card can be shot from each of them (#1621).
// The set "contract-item" of web-shots-fixtures.mjs: "refetch" first, then
// the first item reward on /contracts/bounties is that name tag. The sets
// "inventory", "chest-open" and "santa-tag" hold it too.
// It is on sale in the live shop and market as well.

/** The live catalog item, named by its live id. */
export const CARD_ITEM = {
	image: "images/items/name_tag.png",
	itemId: "6b17c15ec0fdef37b62ce67f",
	name: "Name Tag: Arcade",
	quality: "Common",
	type: "Name Tag",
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

/** The live contracts with one item reward changed to CARD_ITEM. */
export const contractItem = () => ({
	reads: {
		"/api/progression/hub": (live) => {
			let done = false;
			const swap = (reward) => {
				if (done || reward.kind !== "item") {
					return reward;
				}
				done = true;
				const { itemId: id, ...item } = CARD_ITEM;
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
