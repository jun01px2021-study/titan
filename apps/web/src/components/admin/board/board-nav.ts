import { SquareKanbanIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav";

/**
 * The staff nav entry of the board (titantf/titan#497), under Overview. Plain
 * data with no client code, so server components can read the nav too.
 */
export const BOARD_NAV_ITEM: AdminNavItem = {
	description: "Open work from GitHub, the forum, support and Discord",
	href: "/admin/board",
	icon: SquareKanbanIcon,
	keywords: "board",
	minRole: "mod",
	title: "Work board",
};
