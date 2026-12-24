// Shop items in a text (#1757): the item and what it costs now. An item the
// Shop does not sell (any more) is not available.
import { StoreItemModel } from "@hype/db";

import {
	cleanItemName,
	type StoreItemLean,
	salePrice,
} from "../../commerce/items";
import { inShopFilter, isInShopNow } from "../../commerce/sale-window";
import { loadDefinitions } from "../../core/item-links";
import { nameSearch } from "../../core/search-names";
import { type StoreItemLike, toItemDefView } from "../../inventory/catalog";
import { plainCredits } from "../../market/trade-post-text";
import {
	byRefs,
	type PageBody,
	type PageSource,
	pageItem,
	toFind,
} from "./source";

/** What the Shop sells now, newest first. */
const findShopItems = nameSearch({
	cost: 0,
	key: "shop-items",
	load: async () =>
		(await StoreItemModel.find(inShopFilter()).sort({ _id: -1 }).lean()).map(
			(doc) => {
				const item = toItemDefView(doc as unknown as StoreItemLike);
				return {
					description: plainCredits(salePrice(item.price, item.sale)),
					href: `/shop?item=${item.itemId}`,
					id: item.itemId,
					image: item.image,
					item: { quality: item.quality, type: item.type },
					keywords: [`${item.quality} ${item.name}`],
					name: item.name,
				};
			}
		),
});

export const shopPages: PageSource = {
	cards: async (refs) => {
		const [docs, items] = await Promise.all([
			StoreItemModel.find(byRefs(refs, "legacyId")).lean(),
			loadDefinitions(new Set(refs)),
		]);
		const cards = new Map<string, PageBody>();
		for (const doc of docs as unknown as StoreItemLean[]) {
			const id = String(doc._id);
			const item = items.get(id) ?? items.get(String(doc.legacyId));
			if (!(item && isInShopNow(doc))) {
				continue;
			}
			const full = doc.price ?? 0;
			const cents = salePrice(full, doc.sale);
			const body: PageBody = {
				action: "View",
				facts: [
					{
						cents,
						label: cents < full ? "Sale price" : "Price",
						value: plainCredits(cents),
					},
				],
				image: null,
				item: pageItem(item),
				progress: null,
				time: null,
				title: cleanItemName(doc.name),
			};
			cards.set(id, body);
			cards.set(String(doc.legacyId), body);
		}
		return cards;
	},
	search: async (q, _viewer, limit) =>
		(await findShopItems(q, limit)).map(toFind),
};
