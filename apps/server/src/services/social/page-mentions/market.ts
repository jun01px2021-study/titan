// Marketplace pages in a text (#1757): an item with how many players sell it
// and the lowest price. A page is one item with every listing of it, so the
// card stays right when one listing is sold.
import { loadDefinitions } from "../../core/item-links";
import { searchSection } from "../../core/search";
import { browseIndex } from "../../market/browse-index";
import { plainCredits } from "../../market/trade-post-text";
import {
	count,
	type PageBody,
	type PageSource,
	pageItem,
	toFind,
} from "./source";

export const marketPages: PageSource = {
	cards: async (refs) => {
		const [items, listings] = await Promise.all([
			loadDefinitions(new Set(refs)),
			browseIndex(),
		]);
		const listed = new Map(listings.map((entry) => [entry.item.id, entry]));
		return new Map(
			[...items].map(([ref, item]): [string, PageBody] => {
				const entry = listed.get(item.id);
				const cents = entry?.minPrice ?? null;
				return [
					ref,
					{
						action: "View",
						facts: [
							{
								label: "Listed",
								value: entry ? count(entry.count) : "None right now",
							},
							...(cents === null
								? []
								: [{ cents, label: "From", value: plainCredits(cents) }]),
						],
						image: null,
						item: pageItem(item),
						progress: null,
						time: null,
						title: item.name,
					},
				];
			})
		);
	},
	search: async (q, viewer, limit) =>
		(await searchSection("market", q, limit, viewer.userId)).map(toFind),
};
