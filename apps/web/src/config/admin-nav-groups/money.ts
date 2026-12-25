import {
	BotIcon,
	CoinsIcon,
	GlobeIcon,
	MegaphoneIcon,
	ScrollTextIcon,
	TicketIcon,
} from "lucide-react";

import { HOUSE_AUCTIONS_NAV_ITEM } from "@/components/market/admin/house-auctions-nav";
import { TRADE_CLOSES_NAV_ITEM } from "@/components/market/admin/trade-closes-nav";
import { TRADE_TAX_NAV_ITEM } from "@/components/market/admin/trade-tax-nav";
import type { AdminNavGroup } from "@/config/admin-nav-types";

/** Balances, trades and what comes in. */
export const MONEY_NAV: AdminNavGroup = {
	icon: CoinsIcon,
	items: [
		{
			// Same role as GET /api/admin/withdrawals/settings (titantf/titan#1695).
			description:
				"Its orders, received items, problem trades, donations and withdrawals",
			href: "/admin/trade-bot",
			icon: BotIcon,
			// What its pages were called before (#1956).
			keywords: "key payments trade cases cash-outs withdrawal limit",
			minRole: "admin",
			title: "Steam trade bot",
		},
		{
			description: "Every change to a player's gems, credits and XP, with CSV",
			href: "/admin/commerce/ledger",
			icon: ScrollTextIcon,
			keywords: "ledger player balances",
			// Same role as GET /api/admin/ledger/:id.
			minRole: "admin",
			title: "Balance history",
		},
		{
			description: "What all players hold and spend, by country",
			href: "/admin/commerce/economy",
			icon: GlobeIcon,
			keywords: "economy",
			// Same role as GET /api/admin/economy.
			minRole: "admin",
			title: "Whole economy",
		},
		TRADE_CLOSES_NAV_ITEM,
		HOUSE_AUCTIONS_NAV_ITEM,
		TRADE_TAX_NAV_ITEM,
		{
			description: "Earned by reports and Workshop items, spent on Titan+",
			href: "/admin/commerce/tickets",
			icon: TicketIcon,
			keywords: "reward tickets",
			minRole: "admin",
			title: "Ticket rewards",
		},
		{
			// Same role as GET /api/admin/ad-earnings (titantf/titan#953).
			description: "What ads and sponsors earned per day",
			href: "/admin/commerce/ad-earnings",
			icon: MegaphoneIcon,
			minRole: "admin",
			title: "Ad earnings",
		},
	],
	title: "Money and trades",
};
