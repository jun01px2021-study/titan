import { GavelIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav-types";

/**
 * The staff nav entry of ban appeals (#1629), under People beside Ban
 * reviews. Plain data with no client code, so server components can read the
 * nav too.
 */
export const BAN_APPEALS_NAV_ITEM: AdminNavItem = {
	description: "Banned players asking to be let back in",
	href: "/admin/ban-appeals",
	icon: GavelIcon,
	minRole: "mod",
	queue: "banAppeals",
	title: "Ban appeals",
};
