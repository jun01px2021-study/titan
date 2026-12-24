import { HandshakeIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav";

/**
 * The staff nav entry of the Outpost close counts (titantf/titan#1373). Plain
 * data with no client code, so server components can read the nav too.
 */
export const TRADE_CLOSES_NAV_ITEM: AdminNavItem = {
	description: "Where players say their posts sold",
	href: "/admin/commerce/trade-closes",
	icon: HandshakeIcon,
	// Same role as GET /api/admin/trade-closes.
	minRole: "admin",
	title: "Outpost sales",
};
