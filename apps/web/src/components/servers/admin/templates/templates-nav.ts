import { LayersIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav";

/**
 * The staff nav entry of server templates (titantf/titan#690), listed under
 * Servers right above Map pools. Plain data with no client code, so server
 * components can read the nav too.
 */
export const TEMPLATES_NAV_ITEM: AdminNavItem = {
	description:
		"What servers run: map pool, missions, plugins, settings, game modes",
	href: "/admin/servers/templates",
	icon: LayersIcon,
	minRole: "mod",
	title: "Templates",
};
