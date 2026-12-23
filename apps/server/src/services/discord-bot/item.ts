// What /item and /market show: a catalogue item found by name or id, its
// shop price and its market numbers. The same data as the public market page.
import { cleanItemDescription } from "../commerce/items";
import { itemImageUrl } from "../inventory/catalog";
import { listingOverview, resolveStoreItem } from "../market/listing-views";
import { itemSummary } from "../market/sales";
import { searchWantable } from "../market/want-catalog";
import type { ItemLookup } from "./world-schemas";

/** Other names that matched, so the asker can narrow the search. */
const ALSO = 5;

const ID_RE = /^(?:[a-f0-9]{24}|\d{1,12})$/i;

async function find(query: string) {
	if (ID_RE.test(query)) {
		const item = await resolveStoreItem(query);
		if (item) {
			return { also: [], item };
		}
	}
	const found = await searchWantable(query, ALSO + 1, true);
	const wanted = query.toLowerCase();
	// An exact name wins over the first name that contains the words.
	const exact = found.find((i) => i.name.toLowerCase() === wanted);
	const item = exact ?? found[0];
	return {
		also: found
			.filter((i) => i !== item)
			.map((i) => i.name)
			.slice(0, ALSO),
		item: item ?? null,
	};
}

/** An item by name or id, with its market: lowest listing, sales, buy orders. */
export async function itemView(query: string): Promise<ItemLookup> {
	const { also, item } = await find(query);
	if (!item) {
		return { status: "not_found" };
	}
	const [market, groups] = await Promise.all([
		itemSummary(item.id),
		listingOverview(),
	]);
	const listed = groups.find((g) => g.item.id === item.id);
	return {
		also,
		item: {
			// Legacy rows keep escaped `\n`: real line breaks, as on the shop (#1257).
			description: cleanItemDescription(item.description),
			id: item.id,
			image: itemImageUrl(item.image) || null,
			name: item.name,
			quality: item.quality,
			shopPrice: item.price > 0 ? item.price : null,
			type: item.type,
		},
		market: { ...market, listings: listed?.count ?? 0 },
		status: "ok",
	};
}
