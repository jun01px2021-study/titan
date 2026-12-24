import { HandCoinsIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav";

/**
 * The staff nav entry of creator sponsorships (#1363). Plain data with no
 * client code, so server components can read the nav too.
 */
export const SPONSORSHIPS_NAV_ITEM: AdminNavItem = {
	description: "Approve videos creators made on our servers",
	href: "/admin/sponsorships",
	icon: HandCoinsIcon,
	keywords: "sponsorships",
	minRole: "mod",
	title: "Creator videos",
};
