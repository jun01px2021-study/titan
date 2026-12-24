import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";

import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";
import { WriterPosts } from "@/components/admin/writers/writer-posts";

export const metadata: Metadata = { title: "Writer posts" };

/**
 * Blog posts from community writers (#232). Moderators read the queue; admins
 * publish, turn down, and choose the writers.
 */
export default async function WriterPostsPage() {
	const me = await requireAdminRole("mod", "/admin/writers");
	return (
		<StaffPage
			description="Blog posts from players with the writer role. They go on the blog only when an admin publishes them."
			title="Writer posts"
		>
			<WriterPosts canDecide={hasRole(me.user.role, "admin")} />
		</StaffPage>
	);
}
