import { PaletteIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav-types";

/**
 * The staff nav entry of the art contests (#404), under Community. Plain data
 * with no client code, so server components can read the nav too.
 */
export const CONTESTS_NAV_ITEM: AdminNavItem = {
	description: "Set up art contests, check the entries, confirm the winner",
	href: "/admin/contests",
	icon: PaletteIcon,
	minRole: "mod",
	title: "Art contests",
};
