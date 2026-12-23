// Test data of a purchase in the shop for the Web shots workflow, the set
// "shop-buy" of web-shots-fixtures.mjs.

/** The shop item the test player buys: a live one, named by its live id. */
const BOUGHT = {
	id: "6b26a0a0241e21f7de36799d",
	level: 87,
	name: "Dud Nuke",
	price: 9999,
	quality: "Epic",
};

const SHOP_BUY = /^\/api\/commerce\/shop\/buy$/;

/** Buying in the shop (/shop?category=Consumable&search=Dud+Nuke, "refetch" first). */
export const shopBuy = (viewer) => () => ({
	reads: { "/api/core/viewer": () => viewer },
	writes: [
		{
			answer: () => ({
				currency: "credits",
				items: [BOUGHT],
				purchaseId: "test-purchase",
				recipient: null,
				replayed: false,
				total: BOUGHT.price,
			}),
			method: "POST",
			path: SHOP_BUY,
		},
	],
});
