import { plainText } from "@hype/contracts/colour-codes";
import { qualifiedName } from "@hype/contracts/items";
import type { Metadata } from "next";

import { LiveAuction } from "@/components/market/auctions/live-auction";
import type { AuctionDetail } from "@/components/market/auctions/types";
import { AUCTIONS_API, auctionHref } from "@/components/market/auctions/views";
import { apiGetForPage } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

interface Props {
	params: Promise<{ id: string }>;
}

/** Request-cached by path, so the metadata and the page share one read. */
const loadAuction = (id: string) =>
	apiGetForPage<AuctionDetail>(
		`${AUCTIONS_API}/${encodeURIComponent(id)}`,
		undefined,
		{ callbackURL: auctionHref(id) }
	);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { id, item } = await loadAuction((await params).id);
	const name = qualifiedName(item.quality, plainText(item.name));
	return pageMetadata({
		description: `${name} is up for auction on the titan.tf Market. Bids are in credits.`,
		// Auctions end within days: search results would go stale.
		noindex: true,
		path: auctionHref(id),
		title: `${plainText(item.name)} · Auction`,
	});
}

/** One auction: the clock, the bids and the buttons. */
export default async function AuctionPage({ params }: Props) {
	const auction = await loadAuction((await params).id);
	return <LiveAuction initial={auction} key={auction.id} />;
}
