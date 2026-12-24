import { CalendarHeartIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav";

/**
 * The staff nav entry of the map of the week (titantf/titan#377). Plain data
 * with no client code, so server components can read the nav too.
 */
export const MAP_WEEK_NAV_ITEM: AdminNavItem = {
	description: "Pick the map shown on the home page",
	href: "/admin/servers/map-week",
	icon: CalendarHeartIcon,
	minRole: "mod",
	title: "Map of the week",
};
