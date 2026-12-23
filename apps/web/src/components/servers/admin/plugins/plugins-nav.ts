import { PuzzleIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav";

/**
 * The staff nav entry of the game server plugins pages, listed under Servers.
 * Plain data with no client code, so server components can read the nav too.
 */
export const PLUGINS_NAV_ITEM: AdminNavItem = {
	description:
		"What each server has loaded, switches to turn plugins off, and uploads",
	href: "/admin/servers/plugins",
	icon: PuzzleIcon,
	minRole: "mod",
	title: "Plugins",
};
