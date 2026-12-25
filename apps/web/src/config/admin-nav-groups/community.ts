import {
	CalendarIcon,
	ImageIcon,
	MessagesSquareIcon,
	SquarePenIcon,
	TagsIcon,
} from "lucide-react";

import { CHAT_REPLACE_NAV_ITEM } from "@/components/admin/chat-replace/chat-replace-nav";
import { CONTESTS_NAV_ITEM } from "@/components/admin/contests/contests-nav";
import { HELPERS_NAV_ITEM } from "@/components/admin/helpers/helpers-nav";
import { HUNTS_NAV_ITEM } from "@/components/admin/hunts/hunts-nav";
import { SPONSORSHIPS_NAV_ITEM } from "@/components/admin/sponsorships/sponsorships-nav";
import { TOURNAMENTS_NAV_ITEM } from "@/components/admin/tournaments/tournaments-nav";
import { WORKSHOP_REVIEWS_NAV_ITEM } from "@/components/admin/workshop-reviews/workshop-reviews-nav";
import { MANIAC_NAV_ITEM } from "@/components/titles/maniac-nav";
import type { AdminNavGroup } from "@/config/admin-nav-types";

/** What players write, upload, make and organise. */
export const COMMUNITY_NAV: AdminNavGroup = {
	icon: MessagesSquareIcon,
	items: [
		{
			description: "Remove or restore what players wrote",
			href: "/admin/posts",
			icon: SquarePenIcon,
			keywords: "posts",
			minRole: "mod",
			title: "Posts and comments",
		},
		{
			description: "Threads, replies and categories",
			href: "/admin/forum",
			icon: MessagesSquareIcon,
			minRole: "mod",
			title: "Forum",
		},
		{
			description: "Names, colours and order of the tags",
			href: "/admin/forum/tags",
			icon: TagsIcon,
			// Same role as the page and the tag endpoints.
			minRole: "admin",
			title: "Forum tags",
		},
		{
			description: "Accept players' pictures for the We Are Titan wall",
			href: "/admin/gallery",
			icon: ImageIcon,
			minRole: "mod",
			queue: "gallerySubmissions",
			title: "Screenshots",
		},
		CHAT_REPLACE_NAV_ITEM,
		SPONSORSHIPS_NAV_ITEM,
		WORKSHOP_REVIEWS_NAV_ITEM,
		CONTESTS_NAV_ITEM,
		TOURNAMENTS_NAV_ITEM,
		HELPERS_NAV_ITEM,
		HUNTS_NAV_ITEM,
		MANIAC_NAV_ITEM,
		{
			description: "Approve events and manage the calendar",
			href: "/admin/events",
			icon: CalendarIcon,
			keywords: "events",
			minRole: "mod",
			queue: "events",
			title: "Player events",
		},
	],
	tab: true,
	title: "Community",
};
