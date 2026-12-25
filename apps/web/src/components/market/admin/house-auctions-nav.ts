import { GavelIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav";

/**
 * The staff nav entry of Titan's own auctions (titantf/titan#244). Plain data
 * with no client code, so server components can read the nav too.
 */
export const HOUSE_AUCTIONS_NAV_ITEM: AdminNavItem = {
	description: "Items Titan puts up for bids",
	flag: "houseAuctions",
	href: "/admin/commerce/auctions",
	icon: GavelIcon,
	// Same role as GET /api/admin/auctions.
	minRole: "admin",
	title: "Titan auctions",
};
