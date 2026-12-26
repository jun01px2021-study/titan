// Data shapes of a live trade. The answers of the server come from
// @hype/contracts/live-trades and the rules of the table from
// @hype/contracts/live-trade-rules; this file adds what only the page has.
import type { Seat } from "@hype/contracts/live-trade-rules";
import type {
	TradeBalance,
	TradeItem,
	TradePlayer,
} from "@hype/contracts/live-trades";

export type { Offer, Seat } from "@hype/contracts/live-trade-rules";
export { otherSeat } from "@hype/contracts/live-trade-rules";
export type {
	InviteCandidate,
	TradeBalance,
	TradeItem,
	TradeMessage,
	TradePlayer,
} from "@hype/contracts/live-trades";

/**
 * What the table needs besides the trade state: who sits where, the
 * viewer's inventory and balance, and every item either side has put down.
 */
export interface LiveTradeSession {
	balance: TradeBalance;
	/** The viewer's inventory, tradable or not. */
	inventory: TradeItem[];
	/** The viewer's inventory and everything on the table, by inventory item id. */
	items: Record<string, TradeItem | undefined>;
	players: Record<Seat, TradePlayer>;
	/** Short code both players see. The finished trade keeps it. */
	ref: string;
	/** Tax on the credits and gems a player receives (#147). */
	taxPercent: number;
	you: Seat;
}
