import { AuctionsPage } from "@/components/market/auctions/auctions-page";
import { auctionsSeo } from "@/components/market/auctions/views";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(auctionsSeo("bids"));

export default function MyBidsPage() {
	return <AuctionsPage scope="bids" />;
}
