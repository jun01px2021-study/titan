import { GaugeIcon, UserCheckIcon } from "lucide-react";

import { BOARD_NAV_ITEM } from "@/components/admin/board/board-nav";
import type { AdminNavGroup } from "@/config/admin-nav-types";

/** What waits for staff, and how Titan is doing. */
export const OVERVIEW_NAV: AdminNavGroup = {
	icon: GaugeIcon,
	items: [
		{
			description: "What needs staff now, and how Titan is doing",
			href: "/admin",
			icon: GaugeIcon,
			minRole: "mod",
			title: "Overview",
		},
		BOARD_NAV_ITEM,
		{
			description: "Whether new players get in, stay and come back",
			href: "/admin/retention",
			icon: UserCheckIcon,
			// Same role as GET /api/admin/retention (titantf/titan#2091).
			minRole: "admin",
			title: "Retention",
		},
	],
	tab: true,
	title: "Overview",
};
