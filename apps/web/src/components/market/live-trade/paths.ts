// Addresses and query keys of the live trades (#535).
import { TRADING_PAGES } from "@/config/trading-pages";

export const LIVE_TRADES_API = "/api/market/live-trades";

/** The page of one table. */
export const liveTradePath = (id: string) =>
	`${TRADING_PAGES.live.path}/${id}` as const;

/** No live topic refreshes these: a press at the table does not load them again. */
export const PLAYERS_KEY = ["market", "live-trade-players"] as const;
export const INVENTORY_KEY = ["market", "live-trade-inventory"] as const;
