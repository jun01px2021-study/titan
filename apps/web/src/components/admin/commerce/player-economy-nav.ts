import { PackageCheckIcon, TicketIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav";

/**
 * Staff nav entries for the numbers players earn and withdraw by, listed under
 * Economy. Plain data with no client code, so server components can read the
 * nav too.
 */
export const PLAYER_ECONOMY_NAV_ITEMS: AdminNavItem[] = [
	{
		description: "Reward tickets: earn rates and the Titan+ price",
		href: "/admin/commerce/tickets",
		icon: TicketIcon,
		minRole: "admin",
		title: "Reward tickets",
	},
	{
		// Same role as GET /api/admin/withdrawals/settings (titantf/titan#1695).
		description: "What a player needs to withdraw metal, and the daily limit",
		href: "/admin/commerce/withdrawals",
		icon: PackageCheckIcon,
		minRole: "admin",
		title: "Withdrawals",
	},
];
