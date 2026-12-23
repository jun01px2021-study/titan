// Browser mock of `key_price` (src-tauri/src/key_price.rs).
// - `no-key-price`: too few listings agree on a price.
import type { KeyPrice } from "./key-price";

export const mockKeyPrice = (scenarios: ReadonlySet<string>): KeyPrice => ({
	key: scenarios.has("no-key-price")
		? null
		: {
				listings: 40,
				scrap: 569,
				updatedAt: new Date(Date.now() - 2 * 3_600_000).toISOString(),
			},
	source: {
		name: "backpack.tf",
		url: "https://backpack.tf/stats/Unique/Mann%20Co.%20Supply%20Crate%20Key/Tradable/Craftable",
	},
});
