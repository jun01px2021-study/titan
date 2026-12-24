import { ORDER_VIEWS } from "@/components/market/orders/views";
import { MARKET_SECTIONS, type MarketSection } from "@/config/market-sections";
import { SUPPLY_PAGES } from "@/config/supply-pages";
import { TRADING_PAGES } from "@/config/trading-pages";

import { type AddressRule, pageByKey } from "./rule";

/**
 * `/market?tab=mine`, and the old site's `/market?mysterybox`. A tab the
 * Market never had opens the Market itself, as it did before.
 */
function marketOf(query: URLSearchParams): string | null {
	const tab = query.get("tab");
	if (tab === null) {
		return query.has("mysterybox") ? MARKET_SECTIONS.mysteryboxes.path : null;
	}
	return Object.hasOwn(MARKET_SECTIONS, tab)
		? MARKET_SECTIONS[tab as MarketSection].path
		: MARKET_SECTIONS.listings.path;
}

/** Old addresses (#1637) of the market, its orders, the trading page and the Supply. */
export const MARKET_ADDRESSES: readonly AddressRule[] = [
	{ from: "/market", keys: ["tab", "mysterybox"], to: marketOf },
	// Bundles were mystery boxes, with an address of that name.
	{
		from: "/market/mystery-boxes",
		keys: [],
		to: () => MARKET_SECTIONS.mysteryboxes.path,
	},
	pageByKey(ORDER_VIEWS.open.path, "view", {
		bought: ORDER_VIEWS.bought.path,
		closed: ORDER_VIEWS.closed.path,
		sold: ORDER_VIEWS.sold.path,
	}),
	// "live" was never a page of its own: it opened the received offers.
	pageByKey(TRADING_PAGES.received.path, "view", {
		faq: TRADING_PAGES.faq.path,
		history: TRADING_PAGES.history.path,
		sent: TRADING_PAGES.sent.path,
		url: TRADING_PAGES.url.path,
	}),
	pageByKey(SUPPLY_PAGES.daily.path, "tab", {
		exclusives: SUPPLY_PAGES.exclusives.path,
		orders: SUPPLY_PAGES.orders.path,
		stock: SUPPLY_PAGES.stock.path,
	}),
];
