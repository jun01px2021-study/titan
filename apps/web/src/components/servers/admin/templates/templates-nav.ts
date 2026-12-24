import { LayersIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav";

/**
 * The staff nav entry of server templates (titantf/titan#690). Plain data with
 * no client code, so server components can read the nav too.
 */
export const TEMPLATES_NAV_ITEM: AdminNavItem = {
	description: "What each server runs: maps, plugins, settings",
	href: "/admin/servers/templates",
	icon: LayersIcon,
	keywords: "templates",
	minRole: "mod",
	title: "Server templates",
};
