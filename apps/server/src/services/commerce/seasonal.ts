// The Seasonal section of the shop (#312): every item on sale now whose sale
// has an end, the first to end on top. The same for every visitor, so one
// answer is shared for a while and dropped with the shop pages
// (CATALOG_CACHE_PREFIX); an item whose sale ends meanwhile leaves at once.
import type { ShopSeasonal } from "@hype/contracts/shop-seasonal";
import { StoreItemModel } from "@hype/db";

import { cached } from "../stats/cache";
import { CATALOG_CACHE_PREFIX, CATALOG_CACHE_TTL_MS } from "./catalog";
import { withSoldThisWeek } from "./item-sales";
import { type StoreItemLean, serializeItem } from "./items";
import { inShopFilter } from "./sale-window";
import { sortBy } from "./sort";

/** Items in the section: a season, not a catalogue. */
const SEASONAL_MAX = 60;

const endOf = (item: ShopSeasonal["items"][number]): number =>
	Date.parse(item.saleRules?.endsAt ?? "");

async function loadSeasonal(now: number): Promise<ShopSeasonal["items"]> {
	const items = await StoreItemModel.find({
		...inShopFilter(now),
		saleEndsAt: { $gt: now },
	})
		.sort(sortBy(["saleEndsAt", 1], ["name", 1], ["_id", 1]))
		.limit(SEASONAL_MAX)
		.lean<StoreItemLean[]>();
	return withSoldThisWeek(items.map(serializeItem));
}

/** GET /shop/seasonal, and the seconds until the first of its sales ends. */
export async function getSeasonal(
	now = new Date()
): Promise<{ seasonal: ShopSeasonal; secondsLeft: number }> {
	const at = now.getTime();
	const loaded = await cached(
		`${CATALOG_CACHE_PREFIX}seasonal`,
		CATALOG_CACHE_TTL_MS,
		() => loadSeasonal(at)
	);
	const items = loaded.filter((item) => endOf(item) > at);
	return {
		seasonal: { items, now: now.toISOString() },
		secondsLeft: Math.min(...items.map((item) => (endOf(item) - at) / 1000)),
	};
}
