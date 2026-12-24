import { ClipboardListIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav-types";

/**
 * The staff nav entry of staff applications (#1363). Plain data with no client
 * code, so server components can read the nav too.
 */
export const APPLICATIONS_NAV_ITEM: AdminNavItem = {
	description: "Players who want to join the team",
	href: "/admin/applications",
	icon: ClipboardListIcon,
	keywords: "applications",
	minRole: "mod",
	title: "Staff applications",
};
