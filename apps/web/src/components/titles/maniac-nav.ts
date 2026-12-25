import { FlameIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav-types";

/** The Maniac title numbers (#779). Same role as the page and its API. */
export const MANIAC_NAV_ITEM: AdminNavItem = {
	description: "Titles for the most active players: numbers and switch",
	href: "/admin/progression/maniacs",
	icon: FlameIcon,
	minRole: "admin",
	title: "Maniac titles",
};
