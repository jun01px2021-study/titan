// Buying from another player's listing on the Market, for the Web shots workflow.

const MARKET_BUY = /^\/api\/market\/listings\/([0-9a-f]{24})\/buy$/;

/** Buying on /market/6b17c160c0fdef37b62cf968 ("refetch" first): its live listings, sold by a made-up player. */
export const marketBuy = (viewer) => () => {
	let listings = [];
	let sold = null;
	return {
		reads: {
			"/api/core/viewer": () => viewer,
			"/api/market/listings/item/6b17c160c0fdef37b62cf968": (live) => {
				listings = live.listings.map((listing) => ({
					...listing,
					seller: {
						...listing.seller,
						avatar: "",
						flair: null,
						name: "Test Seller",
						nameColor: "",
						steamId: "0",
						userId: "test-seller",
					},
				}));
				return {
					...live,
					listings: listings.filter((listing) => listing.id !== sold),
				};
			},
		},
		writes: [
			{
				answer: ([, id]) => {
					const { item, price } = listings.find((listing) => listing.id === id);
					sold = id;
					return { item, label: item.name, level: 64, price };
				},
				method: "POST",
				path: MARKET_BUY,
			},
		],
	};
};
