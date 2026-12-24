import { TrophyIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav-types";

/**
 * The staff nav entry of the tournaments (#108), under Community. Plain data
 * with no client code, so server components can read the nav too.
 */
export const TOURNAMENTS_NAV_ITEM: AdminNavItem = {
	description: "Set up and start Battle of Titan.TF",
	href: "/admin/tournaments",
	icon: TrophyIcon,
	keywords: "tournament battle rounds",
	minRole: "admin",
	title: "Tournaments",
};
