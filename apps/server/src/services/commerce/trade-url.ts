// The rule for every order that ends in a Steam trade (#1738): the player has
// saved the trade URL of their own Steam account, one the bot and staff can
// send an offer to. Checked when an order is placed; the bot checks it again
// before it sends anything (../tradebot/payout-order).
import { tryToSteamId64 } from "@hype/db/lib/steamid";

import { tradeTokenOf } from "../tradebot/trade-hold";
import { CommerceError } from "./errors";
import type { CommerceProfile } from "./users";

type TradeUrlOwner = Pick<CommerceProfile, "steamId" | "tradeUrl">;

/** The saved trade URL is a working one of the player's own Steam account. */
export const hasOwnTradeUrl = ({ steamId, tradeUrl }: TradeUrlOwner): boolean =>
	tradeTokenOf(tradeUrl ?? "", tryToSteamId64(steamId) ?? "") !== null;

/** 400 TRADE_URL_REQUIRED without the player's own trade URL. */
export function assertTradeUrl(profile: TradeUrlOwner): void {
	if (hasOwnTradeUrl(profile)) {
		return;
	}
	throw new CommerceError(
		400,
		"TRADE_URL_REQUIRED",
		profile.tradeUrl
			? "Your saved Steam trade URL is not the one of your Steam account. Save your own in Settings, under Privacy."
			: "Save your Steam trade URL first, in Settings under Privacy."
	);
}
