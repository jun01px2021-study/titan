import type { Route } from "next";

import { EVENTS_PAGES } from "@/config/events-pages";

/**
 * Same names as the sidebar's Events group (`config/nav.ts`), so "Calendar"
 * always means /calendar.
 */
export const EVENTS_NAV: {
	/** Another page this item is lit on: a tab of the page it opens. */
	also?: Route;
	auth?: boolean;
	href: Route;
	label: string;
	staff?: boolean;
}[] = [
	{ also: EVENTS_PAGES.past.path, href: "/events", label: "Events" },
	{ auth: true, href: "/events/my", label: "My events" },
	{ auth: true, href: "/events/participated", label: "Participated" },
	{ href: "/calendar", label: "Calendar" },
	{ href: "/raids", label: "Raids" },
	{ href: "/events/seasonal", label: "Seasonal events" },
	{ href: "/admin/events", label: "Review", staff: true },
];
