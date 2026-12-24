import { GaugeIcon } from "lucide-react";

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
	],
	tab: true,
	title: "Overview",
};
