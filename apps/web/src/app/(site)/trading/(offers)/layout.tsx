import type { ReactNode } from "react";

import { TradingNav } from "@/components/market/trading-views";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { getMe } from "@/lib/session";

/** Around the pages of the trade offers (config/trading-pages.ts). */
export default async function TradingLayout({
	children,
}: {
	children: ReactNode;
}) {
	const me = await getMe();
	return (
		<PageContainer>
			<PageHeader
				description="Send and receive offers of items, credits and gems. Offers expire after 2 weeks."
				title="Trade"
			/>
			{me ? <TradingNav /> : null}
			{children}
		</PageContainer>
	);
}
