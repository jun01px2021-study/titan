// Test data of "You own 3" (#1425) for the Web shots workflow, the set "owned"
// of web-shots-fixtures.mjs: /shop, /gifts and /supply with "refetch" first.
// The test player owns copies of what the live pages sell at that moment, so
// the set needs no list of items that would grow old with the daily deals.

const COMMERCE = "https://titan.tf/api/commerce";
/** Copies of the 1st, 2nd... item of each shelf; 0 shows no count at all. */
const COPIES = [3, 1, 0, 12, 2];
const SHOP_BUY = /^\/api\/commerce\/shop\/buy$/;

/** A public list of the live site; a failed one leaves its shelf without counts. */
const live = (path) =>
	fetch(`${COMMERCE}${path}`)
		.then((answer) => (answer.ok ? answer.json() : null))
		.catch(() => null);

/** Every shelf of the three pages, as lists of items. */
async function shelves() {
	const [front, gifts, supply, grid] = await Promise.all([
		live("/shop/front"),
		live("/gifts"),
		live("/supply"),
		live("/shop/items?category=Consumable&limit=24&order=1&page=1&search="),
	]);
	return [
		front?.deals?.items,
		front?.newItems,
		front?.popular,
		gifts?.plus,
		gifts?.giftcards,
		gifts?.exppacks,
		supply?.offers
			.filter((offer) => offer.state === "live")
			.flatMap((offer) => offer.items),
		grid?.items,
	].map((items) => items ?? []);
}

/** The player's counts, and a purchase in the shop that adds to them. */
export const youOwn = (viewer) => () => {
	const items = new Map();
	const counts = {};
	const stock = async () => {
		for (const shelf of await shelves()) {
			for (const [index, item] of shelf.entries()) {
				if (!items.has(item.id)) {
					items.set(item.id, item);
					counts[item.id] = COPIES[index % COPIES.length];
				}
			}
		}
	};
	let stocked = null;
	return {
		reads: {
			"/api/commerce/owned": async () => {
				stocked ??= stock();
				await stocked;
				// The API lists no item at 0.
				return {
					counts: Object.fromEntries(
						Object.entries(counts).filter(([, count]) => count > 0)
					),
				};
			},
			"/api/core/viewer": () => viewer,
		},
		writes: [
			{
				answer: (_match, { amount = 1, expectedPrice = 0, itemId }) => {
					counts[itemId] = (counts[itemId] ?? 0) + amount;
					const item = items.get(itemId);
					const bought = {
						id: itemId,
						level: null,
						name: item?.name ?? "Test item",
						price: expectedPrice,
						quality: item?.quality ?? "Common",
					};
					return {
						currency: "credits",
						items: Array.from({ length: amount }, () => bought),
						purchaseId: "test-purchase",
						recipient: null,
						replayed: false,
						total: expectedPrice * amount,
					};
				},
				method: "POST",
				path: SHOP_BUY,
			},
		],
	};
};
