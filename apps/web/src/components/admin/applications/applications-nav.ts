import { ClipboardListIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav-types";

/**
 * The staff nav entry of staff applications (#1363), under Support below
 * Sponsorships. Plain data with no client code, so server components can
 * read the nav too.
 */
export const APPLICATIONS_NAV_ITEM: AdminNavItem = {
	description: "Staff applications: role, status, eligibility, answers",
	href: "/admin/applications",
	icon: ClipboardListIcon,
	minRole: "mod",
	title: "Applications",
};
