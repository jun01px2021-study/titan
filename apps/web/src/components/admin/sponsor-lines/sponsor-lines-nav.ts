import { BadgeDollarSignIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav";

/**
 * The staff nav entry of the sponsor line in chat (#99). Plain data with no
 * client code, so server components can read the nav too.
 */
export const SPONSOR_LINES_NAV_ITEM: AdminNavItem = {
	description: "The labelled ad line in chat",
	href: "/admin/sponsor-lines",
	icon: BadgeDollarSignIcon,
	minRole: "mod",
	title: "Sponsor lines",
};
