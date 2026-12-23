import type { ReactNode } from "react";

import { MarketTabs } from "@/components/market/browse/market-tabs";
import { MarketMerchant } from "@/components/merchants/merchants";
import { PageContainer } from "@/components/site/page-header";
import { Outpost } from "@/components/tf2/outpost/outpost-lazy";

/**
 * The Outpost (#1637): one view over every address under /outpost. It lives
 * in the layout, so moving between the open trades, your own, one trade and
 * the form keeps what is loaded; the pages below only bring their titles.
 */
export default function OutpostLayout({ children }: { children: ReactNode }) {
	return (
		<>
			<MarketMerchant />
			<PageContainer>
				<MarketTabs />
				<div className="pt-4">
					<Outpost />
				</div>
			</PageContainer>
			{children}
		</>
	);
}
