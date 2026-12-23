// What a key trades for in metal on backpack.tf (#844). Everything else here
// prices a key by the shop (./item-prices.ts); players want the market's
// price, so the key has a row in tf2_item_prices too. This only reads the row
// and keeps it in line: the tf2-item-prices job asks backpack.tf.

import type { KeyPrice } from "@hype/contracts/tf2-trading/key-price";

import { tradingDeps } from "../trading/live-deps";
import { KEY, listedPrice } from "./item-prices";

const SOURCE = {
	name: "backpack.tf",
	url: "https://backpack.tf/stats/Unique/Mann%20Co.%20Supply%20Crate%20Key/Tradable/Craftable",
};

export async function keyPrice(): Promise<KeyPrice> {
	const catalog = await tradingDeps().catalog();
	const price = await listedPrice(catalog, { defindex: KEY });
	return { key: price, source: SOURCE };
}
