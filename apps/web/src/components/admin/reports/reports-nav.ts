import { FlagIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav";

/**
 * The staff nav entry of player and content reports (titantf/titan#1629).
 * Plain data with no client code, so server components can read the nav too.
 */
export const REPORTS_NAV_ITEM: AdminNavItem = {
	description: "Players, posts and trades that were reported",
	href: "/admin/reports",
	icon: FlagIcon,
	keywords: "reports",
	minRole: "mod",
	queue: "reports",
	title: "Player reports",
};
