import { toAccountId } from "@hype/db/lib/steamid";

/** The Steam trade URL of this test player's own account. */
export const ownTradeUrl = (steamId: string): string =>
	`https://steamcommunity.com/tradeoffer/new/?partner=${toAccountId(steamId)}&token=abcdEFGH`;

/** A saved trade URL that belongs to somebody else. */
export const FOREIGN_TRADE_URL =
	"https://steamcommunity.com/tradeoffer/new/?partner=12345&token=abcdEFGH";
