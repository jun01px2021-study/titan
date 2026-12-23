import { TradingPage } from "@/components/market/trading-page";
import { TradeUrlCard } from "@/components/market/trading-views";
import { tradingSeo } from "@/config/trading-pages";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(tradingSeo("url"));

export default function TradeUrlPage() {
	return (
		<TradingPage view="url">
			<TradeUrlCard />
		</TradingPage>
	);
}
