import { HandHeartIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav-types";

/**
 * The staff nav entry of the helper candidates (#178), under Community. Plain
 * data with no client code, so server components can read the nav too.
 */
export const HELPERS_NAV_ITEM: AdminNavItem = {
	description: "Players newcomers thank the most, as candidates",
	href: "/admin/helpers",
	icon: HandHeartIcon,
	keywords: "newcomers mentors candidates",
	minRole: "mod",
	title: "Helpers",
};
