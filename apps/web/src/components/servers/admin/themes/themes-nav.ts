import { PaletteIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav";

/**
 * The staff nav entry of the map themes pages. Plain data with no client code,
 * so server components can read the nav too.
 */
export const THEMES_NAV_ITEM: AdminNavItem = {
	description: "Sky, light and fog on each server",
	href: "/admin/servers/themes",
	icon: PaletteIcon,
	minRole: "mod",
	title: "Map themes",
};
