import { HandshakeIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav";

/**
 * The staff nav entry of trade bans (#1695), listed under People with the
 * appeals that wait. Plain data with no client code, so server components can
 * read the nav too.
 */
export const TRADE_BANS_NAV_ITEM: AdminNavItem = {
	description: "Players who may play but not trade, and their appeals",
	href: "/admin/trade-bans",
	icon: HandshakeIcon,
	// Same role as GET /api/admin/trade-bans.
	minRole: "mod",
	queue: "tradeBanAppeals",
	title: "Trade bans",
};
