import { PercentIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav";

/**
 * The staff nav entry of the trade tax (titantf/titan#147). Plain data with no
 * client code, so server components can read the nav too.
 */
export const TRADE_TAX_NAV_ITEM: AdminNavItem = {
	description: "What a trade takes from the credits and gems in it",
	href: "/admin/commerce/trade-tax",
	icon: PercentIcon,
	keywords: "trading fee percent",
	// Same role as GET /api/admin/trade-tax.
	minRole: "admin",
	title: "Trade tax",
};
