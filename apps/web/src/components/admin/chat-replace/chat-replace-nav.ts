import { ReplaceIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav";

/**
 * The staff nav entry of the chat replacements (#177). Plain data with no
 * client code, so server components can read the nav too.
 */
export const CHAT_REPLACE_NAV_ITEM: AdminNavItem = {
	description: "Words others read differently in chat",
	href: "/admin/chat-replace",
	icon: ReplaceIcon,
	keywords: "words filter swap censor",
	minRole: "mod",
	title: "Chat replacements",
};
