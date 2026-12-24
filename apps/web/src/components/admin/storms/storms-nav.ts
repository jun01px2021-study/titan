import { CloudLightningIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav";

/**
 * The staff nav entry of the network Overcharge Storms (titantf/titan#1973),
 * below Event and season dates. Plain data with no client code, so server components can
 * read the nav too.
 */
export const STORMS_NAV_ITEM: AdminNavItem = {
	description: "How often every server gets a Storm, and start one now",
	href: "/admin/storms",
	icon: CloudLightningIcon,
	// Mirrors the admin guard of /api/admin/storms.
	minRole: "admin",
	title: "Overcharge Storms",
};
