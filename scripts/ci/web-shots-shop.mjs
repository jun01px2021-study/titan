// Test data of a purchase in the shop for the Web shots workflow, the sets
// "shop-buy" and "shop-buy-look" of web-shots-fixtures.mjs.

/** The shop items the test player buys: live ones, named by their live ids. */
const BOUGHT = {
	id: "6b26a0a0241e21f7de36799d",
	level: 87,
	name: "Dud Nuke",
	price: 9999,
	quality: "Epic",
};

/** A site item (/shop?category=Site+Look&search=Party+hat). */
export const PARTY_HAT = {
	id: "6b2a43196fae653228550d4c",
	level: null,
	name: "Party hat",
	price: 3000,
	quality: "Common",
};

const SHOP_BUY = /^\/api\/commerce\/shop\/buy$/;

/** Buying in the shop (/shop?category=Consumable&search=Dud+Nuke, "refetch" first). */
export const shopBuy =
	(viewer, bought = BOUGHT) =>
	() => ({
		reads: { "/api/core/viewer": () => viewer },
		writes: [
			{
				answer: () => ({
					currency: "credits",
					items: [bought],
					purchaseId: "test-purchase",
					recipient: null,
					replayed: false,
					total: bought.price,
				}),
				method: "POST",
				path: SHOP_BUY,
			},
		],
	});
