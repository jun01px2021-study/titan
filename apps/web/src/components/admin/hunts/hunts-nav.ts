import { WalletCardsIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav-types";

/**
 * The staff nav entry of The Hunt (#387), under Community beside the art
 * contests: both are run by staff and end with one winner. Plain data with no
 * client code, so server components can read the nav too.
 */
export const HUNTS_NAV_ITEM: AdminNavItem = {
	description: "Set up a hunt for nine cards, start it and see who found them",
	href: "/admin/hunts",
	icon: WalletCardsIcon,
	keywords: "hunt cards clues prize iconic event automatic queue settings",
	// Mirrors the admin guard of /api/admin/hunts.
	minRole: "admin",
	title: "The Hunt",
};
