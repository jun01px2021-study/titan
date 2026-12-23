// What the site sells a TF2 item for (titantf/titan#524), next to the guide
// price the Outpost shows: read from sellers only (./listing-price.ts), and
// held back while it is far under what the item cost lately. Pure.
import type { Tf2ItemPriceDoc } from "@hype/db";

import type { ListingPrice } from "./listing-price";

const DAY_MS = 86_400_000;

/** The highest price of this long counts as what the item cost lately. */
const PEAK_MS = 14 * DAY_MS;
/** Under this part of it the item is not sold until the price is back. */
const MIN_OF_PEAK = 0.7;
/** The site does not sell at a price older than this. */
export const SALE_MAX_AGE_MS = DAY_MS;

export type SaleFields = Pick<
	Tf2ItemPriceDoc,
	"salePeak" | "salePeakAt" | "saleScrap"
>;

/** What a row's sale fields become after a new reading. */
export function nextSale(
	last: Partial<SaleFields>,
	price: ListingPrice | null,
	now: number
): SaleFields {
	const { salePeak = null, salePeakAt = null } = last;
	if (!price) {
		return { salePeak, salePeakAt, saleScrap: null };
	}
	const keepsPeak =
		salePeak !== null &&
		salePeakAt !== null &&
		price.scrap < salePeak &&
		now - salePeakAt.getTime() <= PEAK_MS;
	return {
		salePeak: keepsPeak ? salePeak : price.scrap,
		salePeakAt: keepsPeak ? salePeakAt : new Date(now),
		saleScrap: price.scrap,
	};
}

/** The scrap the site sells the item for now; undefined when it does not. */
export function saleScrapOf(
	row: (Partial<SaleFields> & Pick<Tf2ItemPriceDoc, "fetchedAt">) | undefined,
	now: number
): number | undefined {
	const { fetchedAt, salePeak, saleScrap } = row ?? {};
	if (
		!(fetchedAt && saleScrap && salePeak) ||
		now - fetchedAt.getTime() > SALE_MAX_AGE_MS ||
		saleScrap < salePeak * MIN_OF_PEAK
	) {
		return;
	}
	return saleScrap;
}
