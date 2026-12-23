// What a key trades for in refined metal (#844): `key_price`
// (src-tauri/src/key_price.rs) reads titan.tf's stored median of the current
// backpack.tf listings.
import type { KeyPrice } from "@hype/contracts/tf2-trading/key-price";
import { useQuery } from "@tanstack/react-query";

import { keys } from "./keys";
import { matchesSearch } from "./pack-sections";
import { call } from "./tauri";

export type { KeyPrice } from "@hype/contracts/tf2-trading/key-price";

export interface KeyPriceCommands {
	key_price: { args: undefined; result: KeyPrice };
}

const SCRAP_PER_REFINED = 9;
const HOUR_MS = 3_600_000;

export const KEY_PRICE_TITLE = "Key and metal prices";

export const matchesKeyPrice = (query: string): boolean =>
	matchesSearch(
		{ description: "refined scrap backpack.tf trading", name: KEY_PRICE_TITLE },
		query
	);

/** titan.tf reads the listings every few hours, so an open page asks rarely. */
export const useKeyPrice = () =>
	useQuery({
		queryFn: () => call("key_price"),
		queryKey: keys.keyPrice,
		refetchInterval: HOUR_MS,
		staleTime: HOUR_MS,
	});

/** Refined metal the way traders write it, cut to two decimals: "63.22 ref". */
export function refinedText(scrap: number): string {
	const refined = Math.floor((scrap * 100) / SCRAP_PER_REFINED) / 100;
	return `${Number.isInteger(refined) ? refined : refined.toFixed(2)} ref`;
}

/** What one refined metal is worth in keys: "0.0158 keys". */
export const refinedInKeys = (scrap: number): string =>
	`${(SCRAP_PER_REFINED / scrap).toLocaleString("en-US", { maximumSignificantDigits: 3 })} keys`;
