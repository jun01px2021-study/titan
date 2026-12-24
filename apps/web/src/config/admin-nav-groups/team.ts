import {
	ActivityIcon,
	MailIcon,
	ScrollTextIcon,
	ShieldIcon,
	ToggleRightIcon,
} from "lucide-react";

import { APPLICATIONS_NAV_ITEM } from "@/components/admin/applications/applications-nav";
import type { AdminNavGroup } from "@/config/admin-nav-types";

/** The staff team, what it did, and the switches of the site. */
export const TEAM_NAV: AdminNavGroup = {
	icon: ShieldIcon,
	items: [
		{
			description: "Staff members, their roles and levels",
			href: "/admin/staff",
			icon: ShieldIcon,
			minRole: "mod",
			title: "Team",
		},
		APPLICATIONS_NAV_ITEM,
		{
			description: "What each staff member did lately",
			href: "/admin/staff/activity",
			icon: ActivityIcon,
			keywords: "moderators actions bans mutes tickets hours last active",
			// Only owners see it, as on the page.
			minRole: "root",
			title: "Staff activity",
		},
		{
			description: "Every staff action, who did it and when",
			href: "/admin/logs",
			icon: ScrollTextIcon,
			minRole: "admin",
			title: "Staff audit log",
		},
		{
			description: "Your @titan.tf address and where it forwards",
			href: "/admin/email",
			icon: MailIcon,
			minRole: "admin",
			title: "Staff email",
		},
		{
			description: "Switch parts of the site on or off",
			href: "/admin/flags",
			icon: ToggleRightIcon,
			keywords: "feature flags",
			// Mirrors the admin guard of /api/admin/flags.
			minRole: "admin",
			title: "Site features",
		},
	],
	title: "Team and site",
};
