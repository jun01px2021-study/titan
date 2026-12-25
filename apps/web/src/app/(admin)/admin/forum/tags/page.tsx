import type { Metadata } from "next";

import { TagManager } from "@/components/admin/forum/tag-manager";
import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminAccess } from "@/components/admin/require-role";
import type { Category } from "@/components/forum/types";
import { apiGetForPage } from "@/lib/api";

export const metadata: Metadata = { title: "Forum tags" };

/**
 * Forum tags (forum_category rows): name, description, colour and order.
 * Admins, or the role the owner chose (#498), as the tag endpoints; it was /forum/tags on the site, which
 * now sends admins here (#1333). The list is read fresh, so a tag shows
 * right after it is made.
 */
export default async function AdminForumTagsPage() {
	await requireAdminAccess("forumTags", "/admin/forum/tags");
	const { items } = await apiGetForPage<{ items: Category[] }>(
		"/api/forum/categories"
	);
	return (
		<StaffPage
			description="Tags group threads; lower priority sorts first. Colour is hex without #."
			title="Forum tags"
		>
			<TagManager initial={items} />
		</StaffPage>
	);
}
