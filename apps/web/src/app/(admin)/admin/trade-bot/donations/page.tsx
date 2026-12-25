import type { Metadata } from "next";

import { TradeBotRoute } from "@/components/tradebot/admin/trade-bot-route";
import { TRADE_BOT_PAGES } from "@/config/admin-tab-pages";

export const metadata: Metadata = { title: TRADE_BOT_PAGES.donations.title };

export default function Page() {
	return <TradeBotRoute tab="donations" />;
}
