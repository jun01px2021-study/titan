import { AuctionsPage } from "@/components/market/auctions/auctions-page";
import { auctionsSeo } from "@/components/market/auctions/views";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(auctionsSeo("all"));

export default function AllAuctionsPage() {
	return <AuctionsPage scope="all" />;
}
