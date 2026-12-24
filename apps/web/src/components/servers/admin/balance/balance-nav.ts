import { ScaleIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav";

/**
 * The staff nav entry of the balance lists, listed under Servers. Plain data
 * with no client code, so server components can read the nav too.
 */
export const BALANCE_NAV_ITEM: AdminNavItem = {
	description:
		"Weapon stats of x1000, x1000 MvM, x10 and Freak Fortress, the bans and subtitles of Machine Attacks, the changes players voted for and every older version",
	href: "/admin/servers/balance",
	icon: ScaleIcon,
	minRole: "mod",
	queue: "balanceSuggestions",
	title: "Weapon balance",
};
