import { PenLineIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav-types";

/**
 * The staff nav entry of the community writers (#232). Plain data with no
 * client code, so server components can read the nav too.
 */
export const WRITER_POSTS_NAV_ITEM: AdminNavItem = {
	description: "Blog posts from community writers",
	href: "/admin/writers",
	icon: PenLineIcon,
	minRole: "mod",
	queue: "writerPosts",
	title: "Writer posts",
};
