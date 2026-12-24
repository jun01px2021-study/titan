import { SwordsIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav";

/**
 * The staff nav entry of mission pools (titantf/titan#1488). Plain data with
 * no client code, so server components can read the nav too.
 */
export const MISSION_POOLS_NAV_ITEM: AdminNavItem = {
	description: "Which MvM missions play, and how often",
	href: "/admin/servers/mission-pools",
	icon: SwordsIcon,
	minRole: "mod",
	title: "Mission pools",
};
