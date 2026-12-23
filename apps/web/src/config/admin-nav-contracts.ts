import {
	BriefcaseIcon,
	CalendarCheckIcon,
	FlagIcon,
	ScrollIcon,
} from "lucide-react";

import type { AdminNavGroup } from "./admin-nav-types";

/**
 * The Contracts section of the staff console: every kind of contract staff
 * look after, with the icons of the site menu's own Contracts rows.
 */
export const CONTRACTS_NAV: AdminNavGroup = {
	icon: ScrollIcon,
	items: [
		{
			description: "Daily contracts that can drop, reported and disabled",
			href: "/admin/progression/daily-pool",
			icon: CalendarCheckIcon,
			minRole: "mod",
			title: "Daily contracts",
		},
		{
			description: "Campaign factory: campaigns, contracts, rewards",
			href: "/admin/challenges",
			icon: FlagIcon,
			minRole: "mod",
			title: "Campaigns",
		},
		{
			description: "Review paid contracts players designed",
			href: "/admin/progression/player-contracts",
			icon: BriefcaseIcon,
			minRole: "mod",
			title: "Player bounties",
		},
	],
	title: "Contracts",
};
