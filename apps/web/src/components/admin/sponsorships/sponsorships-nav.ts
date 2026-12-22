import { HandCoinsIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav";

/**
 * The staff nav entry of creator sponsorships (#1363), under Support right
 * below Tickets. Plain data with no client code, so server components can
 * read the nav too.
 */
export const SPONSORSHIPS_NAV_ITEM: AdminNavItem = {
	description: "Creator sponsorships: sponsor, server, amount, period, status",
	href: "/admin/sponsorships",
	icon: HandCoinsIcon,
	minRole: "mod",
	title: "Sponsorships",
};
