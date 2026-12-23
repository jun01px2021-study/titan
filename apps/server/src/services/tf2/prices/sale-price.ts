// What the site sells a TF2 item for (titantf/titan#524), next to the guide
// price the Outpost shows: read from sellers only (./listing-price.ts), and
// held back while it is far under what the item cost lately. Pure.
import type { Tf2ItemPriceDoc } from "@hype/db";

import type { ListingPrice } from "./listing-price";

const DAY_MS = 86_400_000;

/**
 * How many days with a reading say what the item cost lately, today included.
 * A lower price has to last for all the others before it is the new one.
 */
const HIGH_DAYS = 15;
/** Under this part of the highest one the item is not sold. */
const MIN_OF_PEAK = 0.7;
/** The site does not sell at a price older than this. */
export const SALE_MAX_AGE_MS = DAY_MS;

export type SaleFields = Pick<Tf2ItemPriceDoc, "saleHighs" | "saleScrap">;

const dayOf = (at: Date | number): number => Math.floor(Number(at) / DAY_MS);

/** What a row's sale fields become after a new reading. */
export function nextSale(
	last: Partial<SaleFields>,
	price: ListingPrice | null,
	now: number
): SaleFields {
	const highs = last.saleHighs ?? [];
	if (!price) {
		return { saleHighs: highs, saleScrap: null };
	}
	const { scrap } = price;
	const today = highs.find(({ at }) => dayOf(at) === dayOf(now));
	const saleHighs = today
		? highs.map((high) =>
				high === today
					? { at: high.at, scrap: Math.max(high.scrap, scrap) }
					: high
			)
		: [...highs, { at: new Date(now), scrap }].slice(-HIGH_DAYS);
	return { saleHighs, saleScrap: scrap };
}

/** Two readings a day apart: the first one has nothing to be compared with. */
const isConfirmed = (first: Date, last: Date): boolean =>
	last.getTime() - first.getTime() >= DAY_MS;

/**
 * The scrap the site sells the item for now; undefined when it does not. With
 * `toShow` a first reading counts too, for a page that takes no orders.
 */
export function saleScrapOf(
	row: (Partial<SaleFields> & Pick<Tf2ItemPriceDoc, "fetchedAt">) | undefined,
	now: number,
	toShow = false
): number | undefined {
	const { fetchedAt, saleHighs = [], saleScrap } = row ?? {};
	const [first] = saleHighs;
	if (
		!(fetchedAt && saleScrap && first) ||
		now - fetchedAt.getTime() > SALE_MAX_AGE_MS ||
		!(toShow || isConfirmed(first.at, fetchedAt))
	) {
		return;
	}
	const peak = Math.max(...saleHighs.map(({ scrap }) => scrap));
	return saleScrap < peak * MIN_OF_PEAK ? undefined : saleScrap;
}
