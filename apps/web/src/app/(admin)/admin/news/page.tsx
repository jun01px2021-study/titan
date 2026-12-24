import type { Metadata } from "next";

import { NewsManager } from "@/components/admin/news/news-manager";
import { requireAdminRole } from "@/components/admin/require-role";

export const metadata: Metadata = { title: "Updates" };

/**
 * Staff news manager: in-game news (legacy news.php), blog posts and the
 * patch notes archive in one place. Mods and up; the blog actions need admin
 * and up, so the viewer's role goes to the client.
 */
export default async function AdminNewsPage() {
	const me = await requireAdminRole("mod", "/admin/news");
	return <NewsManager role={me.user.role} />;
}
