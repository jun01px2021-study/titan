import {
	BellRingIcon,
	CalendarIcon,
	MegaphoneIcon,
	NewspaperIcon,
	RssIcon,
} from "lucide-react";

import { DAILY_QUOTES_NAV_ITEM } from "@/components/admin/daily-quotes/daily-quotes-nav";
import { SPONSOR_LINES_NAV_ITEM } from "@/components/admin/sponsor-lines/sponsor-lines-nav";
import { WRITER_POSTS_NAV_ITEM } from "@/components/admin/writers/writers-nav";
import type { AdminNavGroup } from "@/config/admin-nav-types";

/** What Titan tells players, on the site, in game and on Discord. */
export const NEWS_NAV: AdminNavGroup = {
	icon: MegaphoneIcon,
	items: [
		{
			description: "What's new, on the site, in game and in the launcher",
			href: "/admin/news",
			icon: NewspaperIcon,
			keywords: "news patch notes blog announcements",
			minRole: "mod",
			title: "Updates",
		},
		WRITER_POSTS_NAV_ITEM,
		{
			description: "The alert cards on every page and the home page",
			href: "/admin/alerts",
			icon: BellRingIcon,
			keywords: "alerts",
			minRole: "admin",
			title: "Site alerts",
		},
		{
			description: "Tell players about Halloween, Smissmas and more",
			href: "/admin/seasonal-events",
			icon: CalendarIcon,
			// Mirrors the admin guard of /api/admin/seasonal-events.
			minRole: "admin",
			title: "Seasonal events",
		},
		{
			description: "Post a message on the Discord server",
			href: "/admin/discord",
			icon: MegaphoneIcon,
			keywords: "discord announcement",
			minRole: "mod",
			title: "Discord announcements",
		},
		DAILY_QUOTES_NAV_ITEM,
		SPONSOR_LINES_NAV_ITEM,
		{
			description: "Outside news that bots post to the feed",
			href: "/admin/feeds",
			icon: RssIcon,
			minRole: "admin",
			title: "News feeds",
		},
	],
	title: "News and messages",
};
