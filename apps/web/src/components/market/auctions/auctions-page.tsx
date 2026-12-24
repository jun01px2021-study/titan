import { MarketTabs } from "@/components/market/browse/market-tabs";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import { apiGetForPage } from "@/lib/api";
import { getMe } from "@/lib/session";

import { LiveAuctionHouse } from "./live-house";
import type { AuctionList } from "./types";
import { AUCTION_VIEWS, AUCTIONS_API, type AuctionScope } from "./views";

/**
 * One page of the auction house (./views.ts). While the `auctions` switch is
 * off the API answers 404, and so does the page.
 */
export async function AuctionsPage({ scope }: { scope: AuctionScope }) {
	const { path } = AUCTION_VIEWS[scope];
	const [me, initial] = await Promise.all([
		getMe(),
		apiGetForPage<AuctionList>(AUCTIONS_API, undefined, { callbackURL: path }),
	]);
	return (
		<PageContainer>
			<MarketTabs />
			<PageHeader
				description="Bid credits on items from other players. Your bid is held until someone outbids you, and a bid in the last 5 minutes adds time."
				title="Auctions"
			/>
			{me || scope === "all" ? (
				<LiveAuctionHouse
					initial={initial}
					scope={scope}
					signedIn={Boolean(me)}
				/>
			) : (
				<SignInRequired
					callbackURL={path}
					description="Your bids and auctions belong to your account."
				/>
			)}
		</PageContainer>
	);
}
