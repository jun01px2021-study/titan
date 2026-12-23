import { MarketPage } from "@/components/market/market-page";
import { marketSeo } from "@/config/market-sections";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(marketSeo("mysteryboxes"));

export default function MysteryBoxesPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	return <MarketPage searchParams={searchParams} section="mysteryboxes" />;
}
