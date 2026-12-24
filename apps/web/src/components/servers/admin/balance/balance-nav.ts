import { ScaleIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav";

/**
 * The staff nav entry of the balance lists. Plain data with no client code, so
 * server components can read the nav too.
 */
export const BALANCE_NAV_ITEM: AdminNavItem = {
	description: "Weapon stats per mode and older versions",
	href: "/admin/servers/balance",
	icon: ScaleIcon,
	minRole: "mod",
	queue: "balanceSuggestions",
	title: "Weapon balance",
};
