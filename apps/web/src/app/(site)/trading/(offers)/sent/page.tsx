import { TradingPage } from "@/components/market/trading-page";
import { OffersList } from "@/components/market/trading-views";
import { tradingSeo } from "@/config/trading-pages";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(tradingSeo("sent"));

export default function SentOffersPage() {
	return (
		<TradingPage view="sent">
			<OffersList box="sent" />
		</TradingPage>
	);
}
