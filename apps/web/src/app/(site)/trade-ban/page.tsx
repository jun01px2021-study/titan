import type { OwnTradeBanResponse } from "@hype/contracts/trade-bans";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PageContainer, PageHeader } from "@/components/site/page-header";
import { TradeBanStatus } from "@/components/trade-ban/trade-ban-status";
import { apiGet } from "@/lib/api";
import { NOINDEX } from "@/lib/seo";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { ...NOINDEX, title: "Trade ban" };

/** The signed-in player's trade ban (#1695): why, until when, one appeal. */
export default async function TradeBanPage() {
	const me = await getMe();
	if (!me) {
		redirect("/login?callbackURL=/trade-ban");
	}
	const initial = await apiGet<OwnTradeBanResponse>("/api/me/trade-ban").catch(
		() => undefined
	);
	return (
		<PageContainer>
			<PageHeader
				description="With a trade ban you can still play and chat, but not trade."
				title="Trade ban"
			/>
			<TradeBanStatus initial={initial} />
		</PageContainer>
	);
}
