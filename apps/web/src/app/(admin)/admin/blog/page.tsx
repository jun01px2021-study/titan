import type { Metadata } from "next";

import { BlogManager } from "@/components/admin/news/blog-manager";
import { requireAdminRole } from "@/components/admin/require-role";

export const metadata: Metadata = { title: "Blog" };

/**
 * Blog posts for staff. Mods and up read the list; publishing, pinning and
 * editing need admin and up, so the viewer's role goes to the client.
 */
export default async function AdminBlogPage() {
	const me = await requireAdminRole("mod", "/admin/blog");
	return <BlogManager role={me.user.role} />;
}
