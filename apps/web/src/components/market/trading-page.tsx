import type { ReactNode } from "react";

import { SignInRequired } from "@/components/site/sign-in-required";
import { TRADING_PAGES, type TradingView } from "@/config/trading-pages";
import { getMe } from "@/lib/session";

/** One page of the trade offers; the layout draws the header and the tabs. */
export async function TradingPage({
	children,
	view,
}: {
	children: ReactNode;
	view: TradingView;
}) {
	return (await getMe()) ? (
		children
	) : (
		<SignInRequired
			callbackURL={TRADING_PAGES[view].path}
			description="Trade offers are tied to your Steam account."
			title="Sign in to trade"
		/>
	);
}
