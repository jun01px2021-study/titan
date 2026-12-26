import type { ReactNode } from "react";
import { SignInRequired } from "@/components/site/sign-in-required";
import { TRADING_PAGES, type TradingView } from "@/config/trading-pages";
import { messagesFor } from "@/i18n/server";
import { translate } from "@/i18n/translate";
import { getMe } from "@/lib/session";

/** One page of the trade offers; the layout draws the header and the tabs. */
export async function TradingPage({
	children,
	view,
}: {
	children: ReactNode;
	view: TradingView;
}) {
	const [me, market] = await Promise.all([getMe(), messagesFor("market")]);
	return me ? (
		children
	) : (
		<SignInRequired
			callbackURL={TRADING_PAGES[view].path}
			description={translate(
				market,
				"Trade offers are tied to your Steam account."
			)}
			title={translate(market, "Sign in to trade")}
		/>
	);
}
