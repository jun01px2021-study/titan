import { CalendarIcon } from "lucide-react";

import type { NavItem } from "./nav-types";

/** The Events row of `navGroups` (nav-groups.ts) with the pages under it. */
export const eventsNavItem: NavItem = {
	children: [
		{ href: "/calendar", title: "Calendar" },
		{ href: "/raids", title: "Raids" },
		{
			href: "/advent",
			keywords: ["christmas", "december", "doors"],
			title: "Advent Calendar",
		},
		{
			href: "/secret-santa",
			keywords: ["christmas", "gift exchange"],
			title: "Secret Santa",
		},
		{
			href: "/events/seasonal",
			keywords: ["halloween", "smissmas", "lunar new year"],
			title: "Seasonal events",
		},
		{ href: "/thanks", keywords: ["thank you"], title: "2026 Gathering" },
		{ auth: true, href: "/events/my", title: "My events" },
		{
			auth: true,
			href: "/events/participated",
			title: "Participated",
		},
		{ auth: true, href: "/events/new", title: "New event" },
	],
	href: "/events",
	icon: CalendarIcon,
	title: "Events",
};
