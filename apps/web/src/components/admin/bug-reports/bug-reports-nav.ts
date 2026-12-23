import { BugIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav";

/**
 * The staff nav entry of bug reports (titantf/titan#1363), under Support
 * right below Tickets. Plain data with no client code, so server components
 * can read the nav too.
 */
export const BUG_REPORTS_NAV_ITEM: AdminNavItem = {
	description: "Bugs, map bugs and exploits by severity, area and GitHub issue",
	href: "/admin/bug-reports",
	icon: BugIcon,
	minRole: "mod",
	title: "Bug reports",
};
