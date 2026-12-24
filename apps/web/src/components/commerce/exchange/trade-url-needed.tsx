"use client";

import { SteamTradeUrlForm } from "@/components/core/steam-trade-url-form";
import { isForeignTradeUrl, TRADE_URL_RE } from "@/components/core/trade-url";
import { useSettings } from "@/components/core/use-settings";
import { useMe } from "@/hooks/use-me";

/** What is wrong with the saved trade URL; null without one, or when it works. */
function savedProblem(
	saved: string,
	steamId: string | null | undefined
): string | null {
	if (isForeignTradeUrl(saved, steamId)) {
		return "The trade URL you saved belongs to another Steam account.";
	}
	return saved && !TRADE_URL_RE.test(saved)
		? "The trade URL you saved does not work."
		: null;
}

/**
 * The field for the Steam trade URL an order still needs (#1738). The Bank
 * takes only the player's own, so it says when the saved one is not.
 */
export function TradeUrlNeeded() {
	const saved = useSettings().data?.privacy.tradeUrl ?? "";
	const problem = savedProblem(saved, useMe().data?.user?.steamId);
	return (
		<>
			{problem ? (
				<p className="pt-3 text-sm text-warning" role="status">
					{problem} Save your own to go on.
				</p>
			) : null}
			<SteamTradeUrlForm saved="" />
		</>
	);
}
