// The tabs of staff pages that have an address each (config/admin-tab-pages.ts),
// for the console search. A page's first tab is its row in the menu.
import type { Role } from "@hype/auth/role-rank";
import {
	KeyRoundIcon,
	type LucideIcon,
	MapIcon,
	MessagesSquareIcon,
	SwordsIcon,
	TicketIcon,
	TruckIcon,
	VoteIcon,
} from "lucide-react";

import {
	BOUNTY_QUEUE_PAGES,
	FORUM_ADMIN_PAGES,
	KEY_PAYMENT_PAGES,
	MAP_ADMIN_PAGES,
	SPONSORED_QUEST_PAGES,
	SUPPLY_ADMIN_PAGES,
	TICKET_QUEUE_PAGES,
	WORKSHOP_REVIEW_PAGES,
} from "@/config/admin-tab-pages";

const tabEntries = (
	icon: LucideIcon,
	minRole: Role,
	keywords: string,
	pages: Readonly<
		Record<string, { description: string; path: string; title: string }>
	>
) =>
	Object.values(pages)
		.slice(1)
		.map(({ description, path, title }) => ({
			href: path,
			icon,
			keywords: `page ${keywords}`,
			minRole,
			sub: description,
			title,
		}));

export const ADMIN_TAB_ENTRIES = [
	...tabEntries(MessagesSquareIcon, "mod", "posts", FORUM_ADMIN_PAGES),
	...tabEntries(MapIcon, "mod", "servers thumbnails", MAP_ADMIN_PAGES),
	...tabEntries(SwordsIcon, "mod", "contracts review", BOUNTY_QUEUE_PAGES),
	...tabEntries(SwordsIcon, "mod", "contracts review", SPONSORED_QUEST_PAGES),
	...tabEntries(TicketIcon, "mod", "queue", TICKET_QUEUE_PAGES),
	...tabEntries(VoteIcon, "mod", "polls review", WORKSHOP_REVIEW_PAGES),
	...tabEntries(TruckIcon, "admin", "store delivery", SUPPLY_ADMIN_PAGES),
	...tabEntries(KeyRoundIcon, "admin", "trade bot metal", KEY_PAYMENT_PAGES),
];
