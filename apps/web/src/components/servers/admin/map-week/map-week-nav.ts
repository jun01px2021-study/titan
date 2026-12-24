import { CalendarHeartIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav";

/**
 * The staff nav entry of the map of the week (titantf/titan#377), listed under
 * Servers below Add maps. Plain data with no client code, so server components
 * can read the nav too.
 */
export const MAP_WEEK_NAV_ITEM: AdminNavItem = {
	description: "Pick the map of a week and let map pools get it",
	href: "/admin/servers/map-week",
	icon: CalendarHeartIcon,
	minRole: "mod",
	title: "Map of the week",
};
