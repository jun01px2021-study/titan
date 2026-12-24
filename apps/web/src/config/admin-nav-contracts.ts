import {
	BriefcaseIcon,
	CalendarCheckIcon,
	FlagIcon,
	HandshakeIcon,
	LayersIcon,
	ScrollIcon,
	TargetIcon,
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
			description: "This week's community goal and the numbers behind it",
			href: "/admin/progression/community-goal",
			icon: TargetIcon,
			minRole: "admin",
			title: "Community goal",
		},
		{
			description: "Review paid contracts players designed",
			href: "/admin/progression/player-contracts",
			icon: BriefcaseIcon,
			minRole: "mod",
			title: "Player bounties",
		},
		{
			description: "Open and ended hire jobs on the Idle server, the fee",
			href: "/admin/progression/hire",
			icon: HandshakeIcon,
			minRole: "mod",
			title: "Player hire",
		},
		{
			description: "Challenge cards players made: remove bad ones",
			href: "/admin/progression/challenge-cards",
			icon: LayersIcon,
			minRole: "mod",
			title: "Challenge cards",
		},
	],
	title: "Contracts",
};
