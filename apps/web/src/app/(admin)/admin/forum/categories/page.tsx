import type { Metadata } from "next";

import { ForumRoute } from "@/components/admin/forum/forum-route";
import { FORUM_ADMIN_PAGES } from "@/config/admin-tab-pages";

export const metadata: Metadata = { title: FORUM_ADMIN_PAGES.categories.title };

export default function Page() {
	return <ForumRoute tab="categories" />;
}
