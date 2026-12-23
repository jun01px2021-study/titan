import { TradingPage } from "@/components/market/trading-page";
import { TradeFaq } from "@/components/market/trading-views";
import { tradingSeo } from "@/config/trading-pages";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(tradingSeo("faq"));

export default function TradingFaqPage() {
	return (
		<TradingPage view="faq">
			<TradeFaq />
		</TradingPage>
	);
}
