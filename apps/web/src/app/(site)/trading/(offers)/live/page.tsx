import { notFound } from "next/navigation";

import { LiveTradeStart } from "@/components/market/live-trade/live-trade-start";
import { TradingPage } from "@/components/market/trading-page";
import { tradingSeo } from "@/config/trading-pages";
import { getFeatureFlags } from "@/lib/feature-flags";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(tradingSeo("live"));

/** Where a live trade starts (#535). Not there while the flag is off. */
export default async function LiveTradingPage() {
	if (!(await getFeatureFlags()).liveTrades) {
		notFound();
	}
	return (
		<TradingPage view="live">
			<LiveTradeStart />
		</TradingPage>
	);
}
