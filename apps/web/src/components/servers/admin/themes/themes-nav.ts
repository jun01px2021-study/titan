import { PaletteIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav";

/**
 * The staff nav entry of the map themes pages, listed under Servers.
 * Plain data with no client code, so server components can read the nav too.
 */
export const THEMES_NAV_ITEM: AdminNavItem = {
	description: "The sky, light and fog of each server's map, and who chose it",
	href: "/admin/servers/themes",
	icon: PaletteIcon,
	minRole: "mod",
	title: "Map themes",
};
