import { type ReactNode, Suspense } from "react";

import { TradingNav } from "@/components/market/trading-nav";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { getMe } from "@/lib/session";

/** The tabs are for members: a guest reads "Sign in to trade" alone. */
async function MemberNav() {
	return (await getMe()) ? <TradingNav /> : null;
}

/**
 * Around the pages of the trade offers (config/trading-pages.ts). It waits for
 * nothing itself: a click shows it at once, with loading.tsx in it.
 */
export default function TradingLayout({ children }: { children: ReactNode }) {
	return (
		<PageContainer>
			<PageHeader
				description="Send and receive offers of items, credits and gems. Offers expire after 2 weeks."
				title="Trade"
			/>
			<Suspense fallback={<TradingNav />}>
				<MemberNav />
			</Suspense>
			{children}
		</PageContainer>
	);
}
