import { requireAdminRole } from "@/components/admin/require-role";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { TRADE_BOT_PAGES, type TradeBotTab } from "@/config/admin-tab-pages";

import { AdminTradeBot } from "./admin-trade-bot";

/** Everything the Steam trade bot does (admin+), on one of its tabs. */
export async function TradeBotRoute({ tab }: { tab: TradeBotTab }) {
	await requireAdminRole("admin", TRADE_BOT_PAGES[tab].path);
	return (
		<PageContainer>
			<PageHeader
				description="What players trade with Titan's bot on Steam: orders, the items it received, trades that went wrong, donations and withdrawals."
				title="Steam trade bot"
			/>
			<AdminTradeBot />
		</PageContainer>
	);
}
