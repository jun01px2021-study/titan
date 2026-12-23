import { TradingPage } from "@/components/market/trading-page";
import { OffersList } from "@/components/market/trading-views";
import { tradingSeo } from "@/config/trading-pages";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(tradingSeo("received"));

export default function ReceivedOffersPage() {
	return (
		<TradingPage view="received">
			<OffersList box="received" />
		</TradingPage>
	);
}
