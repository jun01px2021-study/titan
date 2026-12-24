import { QuoteIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav";

/**
 * The staff nav entry of the quote of the day (#195), under Announcements.
 * Plain data with no client code, so server components can read the nav too.
 */
export const DAILY_QUOTES_NAV_ITEM: AdminNavItem = {
	description: "The TF2 quote in the Today menu and on the daily tasks page",
	href: "/admin/daily-quotes",
	icon: QuoteIcon,
	minRole: "mod",
	title: "Quote of the day",
};
