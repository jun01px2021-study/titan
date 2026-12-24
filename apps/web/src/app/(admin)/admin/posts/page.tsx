import type { Metadata } from "next";

import { StaffPage } from "@/components/admin/kit/surface";
import { PostsManager } from "@/components/admin/posts/posts-manager";
import { requireAdminRole } from "@/components/admin/require-role";

export const metadata: Metadata = { title: "Posts and comments" };

/**
 * Posts manager: activity posts, their comments and profile comments.
 * Filters live in the address bar (`kind`, `state`, `q`, `author`, `page`)
 * and are read by the manager itself; the player page links here with
 * `author=<user id or SteamID>`.
 */
export default async function AdminPostsPage() {
	const me = await requireAdminRole("mod", "/admin/posts");
	return (
		<StaffPage
			description="Remove what breaks the rules, or restore what was removed by mistake."
			title="Posts and comments"
		>
			<PostsManager viewerId={me.user.id} />
		</StaffPage>
	);
}
