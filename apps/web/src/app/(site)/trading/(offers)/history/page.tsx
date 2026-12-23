import { TradingPage } from "@/components/market/trading-page";
import { OffersList } from "@/components/market/trading-views";
import { tradingSeo } from "@/config/trading-pages";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(tradingSeo("history"));

export default function TradeHistoryPage() {
	return (
		<TradingPage view="history">
			<OffersList box="history" />
		</TradingPage>
	);
}
