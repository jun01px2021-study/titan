import { TicketIcon } from "lucide-react";

import { BUG_REPORTS_NAV_ITEM } from "@/components/admin/bug-reports/bug-reports-nav";
import { REPORTS_NAV_ITEM } from "@/components/admin/reports/reports-nav";
import type { AdminNavGroup } from "@/config/admin-nav-types";

/** What players send to staff and wait for an answer to. */
export const SUPPORT_NAV: AdminNavGroup = {
	icon: TicketIcon,
	items: [
		{
			description: "Answer players who asked for help",
			href: "/admin/support/tickets",
			icon: TicketIcon,
			keywords: "tickets support",
			minRole: "mod",
			queue: "tickets",
			title: "Support tickets",
		},
		REPORTS_NAV_ITEM,
		BUG_REPORTS_NAV_ITEM,
	],
	tab: true,
	title: "Support",
};
