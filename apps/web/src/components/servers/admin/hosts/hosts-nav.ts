import { ServerIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav";

/**
 * The staff nav entry of the server machines pages. Plain data with no client
 * code, so server components can read the nav too.
 */
export const HOSTS_NAV_ITEM: AdminNavItem = {
	description: "Status, console, files and backups",
	href: "/admin/servers/hosts",
	icon: ServerIcon,
	minRole: "mod",
	title: "Server machines",
};
