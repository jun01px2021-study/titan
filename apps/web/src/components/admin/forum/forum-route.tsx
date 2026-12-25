import { hasRole } from "@hype/auth/role-rank";

import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";
import { canUse } from "@/config/admin-access";
import {
	FORUM_ADMIN_PAGES,
	type ForumAdminTab,
} from "@/config/admin-tab-pages";

import { ForumManager } from "./forum-manager";

/**
 * Forum manager: threads, replies and categories, a page each. The filters
 * live in the address bar (`state`, `category`, `q`, `author`, `thread`,
 * `page`) and are read by the manager itself. Moderators moderate threads and
 * replies; adding, editing and reordering categories needs admin, or the role the
 * owner chose for forum tags (#498). The archive age stays with admins.
 */
export async function ForumRoute({ tab }: { tab: ForumAdminTab }) {
	const me = await requireAdminRole("mod", FORUM_ADMIN_PAGES[tab].path);
	return (
		<StaffPage
			description="Pin, lock and sort threads, remove what breaks the rules, restore what staff removed by mistake."
			title="Forum"
		>
			<ForumManager
				canEditArchive={hasRole(me.user.role, "admin")}
				canManageCategories={canUse(me, "forumTags")}
				viewerId={me.user.id}
			/>
		</StaffPage>
	);
}
